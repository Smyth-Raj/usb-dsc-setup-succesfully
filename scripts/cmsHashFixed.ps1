param (
    [Parameter(Mandatory = $true)]
    [string]$HashHex  # Hash of the PDF file (SHA256)
)

$ErrorActionPreference = "Stop"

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
    if (-not $HashHex -or $HashHex -notmatch '^[0-9a-fA-F]+$') {
        throw "Invalid or missing hash. Must be a hexadecimal string."
    }

    $hashBytes = Convert-HexStringToBytes -HexString $HashHex

    # Load removable cert with private key
    $removableCerts = Get-ChildItem Cert:\CurrentUser\My | Where-Object {
        $_.HasPrivateKey -and $_.PrivateKey.CspKeyContainerInfo.Removable
    }
    if ($removableCerts.Count -eq 0) {
        throw "No removable certificates with private keys found."
    }

    # Select the first certificate for simplicity here (or prompt user)
    $cert = $removableCerts[0]

    # ContentInfo expects the original content, but you only have the hash
    # So, you create a ContentInfo with the raw hash bytes (rare but possible)
    $contentInfo = New-Object System.Security.Cryptography.Pkcs.ContentInfo -ArgumentList $hashBytes

    # Create a SignedCms object in detached mode (meaning original content not embedded)
    $signedCms = New-Object System.Security.Cryptography.Pkcs.SignedCms -ArgumentList $contentInfo, $true

    # Create CmsSigner with the certificate
    $cmsSigner = New-Object System.Security.Cryptography.Pkcs.CmsSigner -ArgumentList $cert

    # Set DigestAlgorithm to SHA256
    $cmsSigner.DigestAlgorithm = [System.Security.Cryptography.Oid]::FromFriendlyName("SHA256", [System.Security.Cryptography.OidGroup]::HashAlgorithm)

    # Compute the signature
    $signedCms.ComputeSignature($cmsSigner)

    # Encode the CMS/PKCS#7 signature (DER bytes)
    $signatureBytes = $signedCms.Encode()

    # Convert to base64 string
    $signatureBase64 = [Convert]::ToBase64String($signatureBytes)

    # Output JSON with signature and cert info
    $output = @{
        signature = $signatureBase64
        cn        = ($cert.Subject -split 'CN=')[1] -split ',' | Select-Object -First 1
        issuer    = $cert.Issuer
        serial    = $cert.SerialNumber
        thumbprint= $cert.Thumbprint
        validFrom = $cert.NotBefore.ToString("o")
        validTo   = $cert.NotAfter.ToString("o")
    }

    $output | ConvertTo-Json -Depth 3
}
catch {
    Write-Error "Error: $($_.Exception.Message)"
    exit 1
}
