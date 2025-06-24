param (
    [string]$DataToSign
)

$ErrorActionPreference = "Stop"
$ProgressPreference = 'SilentlyContinue'

function Parse-DistinguishedName {
    param([string]$dn)
    $components = @{}
    $parts = $dn -split ',' | ForEach-Object { $_.Trim() }
    foreach ($part in $parts) {
        $kv = $part -split '='
        if ($kv.Length -eq 2) {
            $components[$kv[0].Trim()] = $kv[1].Trim()
        }
    }
    return $components
}

try {
    # Determine output directory based on platform
    $outputDir = if ($PSVersionTable.Platform -eq 'Unix') { "/tmp/tempDsc/certs" } else { "C:\tempDsc\certs" }
    
    # Create output directory if it doesn't exist
    if (-not (Test-Path $outputDir)) {
        Write-Output "Creating directory: $outputDir"
        New-Item -Path $outputDir -ItemType Directory -Force | Out-Null
    }

    # Get certificate
    $cert = Get-ChildItem -Path Cert:\CurrentUser\My | Where-Object {
        $_.HasPrivateKey -and $_.PrivateKey.CspKeyContainerInfo.Removable
    } | Select-Object -First 1

    if (-not $cert) {
        throw "No suitable USB certificate found."
    }

    # Parse issuer components
    $issuerComponents = Parse-DistinguishedName -dn $cert.Issuer

    # Build certificate info
    $certInfo = @{
        serial          = $cert.SerialNumber
        subject         = $cert.Subject
        cnName          = ($cert.Subject -split 'CN=')[1] -split ',' | Select-Object -First 1
        issuer          = $cert.Issuer
        issuerComponents = $issuerComponents
        validFrom       = $cert.NotBefore.ToString("o")
        thumbprint      = $cert.Thumbprint
        validTo         = $cert.NotAfter.ToString("o")
    }

    # Handle signing if DataToSign is provided
    if ($DataToSign) {
        $bytesToSign = [System.Text.Encoding]::UTF8.GetBytes($DataToSign)
        $hashAlgorithm = "SHA256"
        $csp = $cert.PrivateKey
        $signedBytes = $csp.SignData($bytesToSign, $hashAlgorithm)
        $certInfo.signedData = [Convert]::ToBase64String($signedBytes)
    }

    # Write to data.json
    $outputFile = Join-Path $outputDir "data.json"
    Write-Output "Writing certificate info to $outputFile"
    $jsonString = $certInfo | ConvertTo-Json -Depth 5
    $utf8NoBom = New-Object System.Text.UTF8Encoding($false)
    $stream = [System.IO.StreamWriter]::new($outputFile, $false, $utf8NoBom)
    $stream.Write($jsonString)
    $stream.Close()

    # Output JSON to console
    Write-Output $jsonString
} catch {
    Write-Error "Error: $($_.Exception.Message)"
    exit 1
}