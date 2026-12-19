# Makes or updates everything in AWS. Sign in first with: aws login
# usage: powershell -File cloud\deploy.ps1 -Email you@example.com
param([Parameter(Mandatory)][string]$Email, [string]$Region = 'ap-south-1', [string]$Stack = 'khaali-ghar')
$ErrorActionPreference = 'Stop'
$here = $PSScriptRoot; $private = if ($env:KG_PRIVATE) { $env:KG_PRIVATE } else { 'E:\esp\private' }
$env:AWS_DEFAULT_REGION = $Region; $env:AWS_PAGER = ''
function Invoke-Aws { $o = & aws @args; if ($LASTEXITCODE) { throw "aws $($args[0]) $($args[1]) failed" }; $o }

$account = Invoke-Aws sts get-caller-identity --query Account --output text
Write-Host "Account ...$($account.Substring(8)), region $Region"
$bucket = "$Stack-deploy-$account"
$buckets = Invoke-Aws s3api list-buckets --query 'Buckets[].Name' --output json | ConvertFrom-Json
if ($buckets -notcontains $bucket) { Invoke-Aws s3 mb "s3://$bucket" | Out-Null }

$packed = Join-Path $env:TEMP 'khaali-ghar-packed.yaml'
Remove-Item "$here\src\__pycache__" -Recurse -ErrorAction SilentlyContinue
Push-Location $here
try {
    Invoke-Aws cloudformation package --template-file template.yaml --s3-bucket $bucket --output-template-file $packed | Out-Null
    Invoke-Aws cloudformation deploy --template-file $packed --stack-name $Stack --no-fail-on-empty-changeset `
        --capabilities CAPABILITY_IAM CAPABILITY_AUTO_EXPAND --parameter-overrides "CostEmail=$Email"
} finally { Pop-Location }
$out = @{}
(Invoke-Aws cloudformation describe-stacks --stack-name $Stack --query 'Stacks[0].Outputs' --output json | Out-String | ConvertFrom-Json) | ForEach-Object { $out[$_.OutputKey] = $_.OutputValue }

# Board B's certificate, made once and kept in the private folder
New-Item -ItemType Directory -Force $private | Out-Null
if (-not (Test-Path "$private\aws_key.pem")) {
    $arn = Invoke-Aws iot create-keys-and-certificate --set-as-active --certificate-pem-outfile "$private\aws_cert.pem" --private-key-outfile "$private\aws_key.pem" --query certificateArn --output text
    Invoke-Aws iot attach-policy --policy-name $out.ThingPolicy --target $arn
    Invoke-Aws iot attach-thing-principal --thing-name home-1 --principal $arn
    Invoke-WebRequest -UseBasicParsing https://www.amazontrust.com/repository/AmazonRootCA1.pem -OutFile "$private\aws_ca.pem"
    Write-Host 'Made a certificate for Board B.'
}
$iot = Invoke-Aws iot describe-endpoint --endpoint-type iot:Data-ATS --query endpointAddress --output text
[IO.File]::WriteAllText("$private\aws_config.h", "#define AWS_HOST `"$iot`"`n#define AWS_DEVICE `"home-1`"`n")

# The app's settings. These are addresses, not secrets; the login protects the data.
[IO.File]::WriteAllText("$here\..\app\src\data\aws-config.json", (@{ api = $out.ApiUrl; region = $Region; clientId = $out.ClientId } | ConvertTo-Json))

# First family login: Cognito mails a temporary password
& { $ErrorActionPreference = 'Continue'; aws cognito-idp admin-get-user --user-pool-id $out.UserPool --username $Email 2>$null | Out-Null }
if ($LASTEXITCODE) { Invoke-Aws cognito-idp admin-create-user --user-pool-id $out.UserPool --username $Email --user-attributes "Name=email,Value=$Email" "Name=email_verified,Value=true" | Out-Null; Write-Host 'Family login made. The temporary password was sent by mail.' }

# Put the app online
Push-Location "$here\..\app"
try {
    npm ci --ignore-scripts | Out-Null; if ($LASTEXITCODE) { throw 'npm ci failed' }
    npm run build | Out-Null; if ($LASTEXITCODE) { throw 'app build failed' }
    $zip = Join-Path $env:TEMP 'khaali-ghar-app.zip'; Remove-Item $zip -ErrorAction SilentlyContinue
    Push-Location dist; & "$env:SystemRoot\System32\tar.exe" -a -c -f $zip (Get-ChildItem -Name); Pop-Location   # names without "./", or Amplify answers 404
    if ($LASTEXITCODE) { throw 'zip failed' }
    $job = Invoke-Aws amplify create-deployment --app-id $out.SiteId --branch-name main --output json | Out-String | ConvertFrom-Json
    Invoke-WebRequest -UseBasicParsing -Method Put -InFile $zip -Uri $job.zipUploadUrl -ContentType 'application/zip' | Out-Null
    Invoke-Aws amplify start-deployment --app-id $out.SiteId --branch-name main --job-id $job.jobId | Out-Null
} finally { Pop-Location }
Write-Host "`nDone.`n  App:  $($out.SiteUrl)`n  API:  $($out.ApiUrl)`nNow load Board B again, so it uses its certificate."
