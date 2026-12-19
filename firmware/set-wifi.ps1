# Saves the home WiFi name and password on this laptop only, outside the project folder.
$ssid = Read-Host 'WiFi name (2.4 GHz, exactly as shown on your phone)'
$sec = Read-Host 'WiFi password (hidden while you type)' -AsSecureString
$pass = [Runtime.InteropServices.Marshal]::PtrToStringBSTR([Runtime.InteropServices.Marshal]::SecureStringToBSTR($sec))
function Format-C($s) { $s.Replace('\','\\').Replace('"','\"') }
$text = "#pragma once`n#define WIFI_SSID `"$(Format-C $ssid)`"`n#define WIFI_PASS `"$(Format-C $pass)`"`n"
New-Item -ItemType Directory -Force 'E:\esp\private' | Out-Null
[IO.File]::WriteAllText('E:\esp\private\wifi_secret.h', $text, (New-Object Text.UTF8Encoding $false))
Write-Host 'Saved. You can close this window now.' -ForegroundColor Green
