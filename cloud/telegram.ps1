# Connects the Telegram bot. Before this: make the bot with @BotFather, and let every family member and the
# neighbour open the bot and press Start (send any message), so their chats can be listed here.
param([string]$Region = 'ap-south-1', [string]$Stack = 'khaali-ghar')
$ErrorActionPreference = 'Stop'; $env:AWS_DEFAULT_REGION = $Region; $env:AWS_PAGER = ''
$s = Read-Host 'Bot token from @BotFather (hidden)' -AsSecureString
$token = [Runtime.InteropServices.Marshal]::PtrToStringBSTR([Runtime.InteropServices.Marshal]::SecureStringToBSTR($s)).Trim()
$api = "https://api.telegram.org/bot$token"
try { $me = Invoke-RestMethod "$api/getMe" } catch { throw 'That token does not work.' }
Write-Host "Bot: @$($me.result.username)"
Invoke-RestMethod "$api/deleteWebhook" | Out-Null      # listing chats only works without a webhook
$chats = (Invoke-RestMethod "$api/getUpdates").result | ForEach-Object { $_.message.chat } | Where-Object { $_ } | Sort-Object id -Unique
if (-not $chats) { throw 'Nobody has written to the bot yet. Ask them to open it and press Start, then run this again.' }
$chats = @($chats); for ($i = 0; $i -lt $chats.Count; $i++) { Write-Host "  $($i + 1). $($chats[$i].first_name) $($chats[$i].title)" }
$fam = @((Read-Host 'Numbers of the FAMILY, like 1,2') -split ',' | ForEach-Object { $chats[[int]$_.Trim() - 1].id })
$n = (Read-Host 'Number of the NEIGHBOUR (Enter for none yet)').Trim(); $nb = if ($n) { $chats[[int]$n - 1].id } else { $null }
$home_ = (Read-Host "Family name for the neighbour's message, like Asha").Trim()
$b = New-Object byte[] 24; [Security.Cryptography.RandomNumberGenerator]::Create().GetBytes($b); $secret = ($b | ForEach-Object { $_.ToString('x2') }) -join ''
$url = (aws cloudformation describe-stacks --stack-name $Stack --query "Stacks[0].Outputs[?OutputKey=='ApiUrl'].OutputValue" --output text); if ($LASTEXITCODE) { throw 'AWS is not ready. Run deploy.ps1 first.' }
$f = Join-Path $env:TEMP ("kg-" + [Guid]::NewGuid() + ".json")   # a file, so the token is not visible in the list of running programs
try {
    $value = @{ token = $token; secret = $secret; family = $fam; neighbour = $nb; home = $home_ } | ConvertTo-Json -Compress
    [IO.File]::WriteAllText($f, (@{ Name = '/khaali-ghar/telegram'; Type = 'SecureString'; Overwrite = $true; Value = $value } | ConvertTo-Json))
    aws ssm put-parameter --cli-input-json "file://$f" | Out-Null; if ($LASTEXITCODE) { throw 'Could not save the settings.' }
} finally { Remove-Item $f -ErrorAction SilentlyContinue }
$body = @{ url = "$url/telegram"; secret_token = $secret; allowed_updates = @('message', 'callback_query') } | ConvertTo-Json
Invoke-RestMethod "$api/setWebhook" -Method Post -ContentType 'application/json' -Body $body | Out-Null
Write-Host "Telegram is connected: $($fam.Count) family chat(s), neighbour: $(if ($nb) { 'yes' } else { 'not yet' }). New settings are used within a few minutes."
