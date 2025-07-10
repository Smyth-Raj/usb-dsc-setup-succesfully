param (
    [Parameter(Mandatory = $true)]
    [string]$DataToSign
)

$ErrorActionPreference = "Stop"
$ProgressPreference = 'SilentlyContinue'

function Convert-HexStringToBytes {
    param (
        [string]$HexString
    )
    if ($HexString.Length % 2 -ne 0) {
        throw "Invalid hex string length. Must be even."
    }
    $byteArray = New-Object byte[] ($HexString.Length / 2)
    for ($i = 0; $i -lt $HexString.Length; $i += 2) {
        $byteArray[$i / 2] = [Convert]::ToByte($HexString.Substring($i, 2), 16)
    }
    return $byteArray
}

try {
    if (-not $DataToSign -or $DataToSign -notmatch '^[0-9a-fA-F]+$') {
        throw "Invalid or missing hash. Must be a hexadecimal string."
    }

    $bytesToSign = Convert-HexStringToBytes -HexString $DataToSign

    # List removable certs
    $removableCerts = Get-ChildItem -Path Cert:\CurrentUser\My | Where-Object {
        $_.HasPrivateKey -and $_.PrivateKey.CspKeyContainerInfo.Removable
    }

    if ($removableCerts.Count -eq 0) {
        throw "No removable certificates with private keys found."
    }

    Write-Host "`nAvailable removable certificates:" -ForegroundColor Cyan
    for ($i = 0; $i -lt $removableCerts.Count; $i++) {
        $c = $removableCerts[$i]
        Write-Host "[$i] Subject: $($c.Subject)"
        Write-Host "    Issuer : $($c.Issuer)"
        Write-Host "    Valid  : $($c.NotBefore) to $($c.NotAfter)`n"
    }

    $selection = Read-Host "Enter the number of the certificate to use (0 to $($removableCerts.Count - 1))"
    if ($selection -notmatch '^\d+$' -or [int]$selection -lt 0 -or [int]$selection -ge $removableCerts.Count) {
        throw "Invalid certificate selection."
    }

    $cert = $removableCerts[$selection]

    $now = Get-Date
    if ($cert.NotBefore -gt $now -or $cert.NotAfter -lt $now) {
        throw "Certificate is not currently valid (expired or not yet valid)."
    }

    # Get RSA private key using legacy method
    $rsa = $cert.PrivateKey
    if (-not $rsa) {
        throw "Failed to get RSA private key from the certificate."
    }

    # OID for SHA256
    $sha256Oid = "2.16.840.1.101.3.4.2.1"

    # Sign the hash bytes (DataToSign should be the hash)
    $signatureBytes = $rsa.SignHash($bytesToSign, $sha256Oid)

    $base64Signature = [Convert]::ToBase64String($signatureBytes)

    $certInfo = @{
        signedData = $base64Signature
        cnName     = ($cert.Subject -split 'CN=')[1] -split ',' | Select-Object -First 1
        issuer     = $cert.Issuer
        serial     = $cert.SerialNumber
        thumbprint = $cert.Thumbprint
        validFrom  = $cert.NotBefore.ToString("o")
        validTo    = $cert.NotAfter.ToString("o")
    }

    $certInfo | ConvertTo-Json -Depth 3
}
catch {
    Write-Error "Error: $($_.Exception.Message)"
    exit 1
}
