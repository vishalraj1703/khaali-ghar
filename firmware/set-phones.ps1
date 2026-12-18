# Saves the family phones' WiFi addresses for Board B in a private file outside this repo.
# Find the address on each phone: Settings > WiFi > your home WiFi > details (MAC address).
$dir = if ($env:KG_PRIVATE) { $env:KG_PRIVATE } else { 'E:\esp\private' }
New-Item -ItemType Directory -Force $dir | Out-Null
$rows = @()
while ($true) {
    $name = (Read-Host 'Name (press Enter to finish)').Trim()
    if (-not $name) { break }
    if ($name -notmatch '^[A-Za-z ]{1,20}$') { Write-Host 'Use only English letters.'; continue }
    $mac = (Read-Host "WiFi address of $name's phone").Trim() -replace '-', ':'
    if ($mac -notmatch '^([0-9a-fA-F]{2}:){5}[0-9a-fA-F]{2}$') { Write-Host 'That is not a WiFi address. It looks like 02:00:00:00:00:01.'; continue }
    $rows += '{"' + $name + '", {' + (($mac -split ':' | ForEach-Object { '0x' + $_ }) -join ',') + '}}'
}
if ($rows) {
    [IO.File]::WriteAllText("$dir\family_phones.h", '#define FAMILY ' + (($rows | ForEach-Object { "$_, " }) -join '') + "`n")
    Write-Host "$($rows.Count) phone(s) saved in $dir. Never put this file on GitHub."
}
