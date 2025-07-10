# Rajendra Verma : : signhash.ps1 
# version : 1 
# param (
#     [string]$DataToSign
# )

# $ErrorActionPreference = "Stop"
# $ProgressPreference = 'SilentlyContinue'

# try {
#     $bytesToSign = [System.Text.Encoding]::UTF8.GetBytes($DataToSign)
#     $hashAlgorithm = "SHA256"

#     $cert = Get-ChildItem -Path Cert:\CurrentUser\My | Where-Object {
#         $_.HasPrivateKey -and $_.PrivateKey.CspKeyContainerInfo.Removable
#     } | Select-Object -First 1

#     if (-not $cert) {
#         throw "No suitable USB certificate found."
#     }

#     $csp = $cert.PrivateKey
#     $signedBytes = $csp.SignData($bytesToSign, $hashAlgorithm)
#     $base64Signature = [Convert]::ToBase64String($signedBytes)

#     $certInfo = @{
#         signedData = $base64Signature
#         cnName     = ($cert.Subject -split 'CN=')[1] -split ',' | Select-Object -First 1
#         issuer     = $cert.Issuer
#         serial     = $cert.SerialNumber
#         thumbprint = $cert.Thumbprint
#         validFrom  = $cert.NotBefore.ToString("o") # ISO 8601 format
#         validTo    = $cert.NotAfter.ToString("o")  # ISO 8601 format
#     }

#     # Use Write-Output to ensure proper result formatting for JSON parsing
#     $certInfo | ConvertTo-Json -Depth 3 | Write-Output
# } catch {
#     Write-Error $_.Exception.Message
#     exit 1
# }

# Rajendra Verma 
# signer.ps1 
# version : 2 

    # **
    #  * @ Developed By : Engineer Rajendra Verma 
    #  * script : @middleware can run and connect with USB DSC DEVICE 
    #  * microservices directional connection between localMachines and USB DSC DEVICE 
    #  *  
    #  * @E_MUDRA connection 
    #  * 
    #  * @ npm install 
    #  * @ npm start 
    #  * 
    #  * 
    #  */

    # param (
    #     [string]$DataToSign
    # )

    # $ErrorActionPreference = "Stop"
    # $ProgressPreference = 'SilentlyContinue'

    # try {
    #     $bytesToSign = [System.Text.Encoding]::UTF8.GetBytes($DataToSign)
    #     $hashAlgorithm = "SHA256"

    #     $cert = Get-ChildItem -Path Cert:\CurrentUser\My | Where-Object {
    #         $_.HasPrivateKey -and $_.PrivateKey.CspKeyContainerInfo.Removable
    #     } | Select-Object -First 1

    #     if (-not $cert) {
    #         throw "No suitable USB certificate found."
    #     }

    #     $csp = $cert.PrivateKey
    #     $signedBytes = $csp.SignData($bytesToSign, $hashAlgorithm)
    #     $base64Signature = [Convert]::ToBase64String($signedBytes)

    #     Write-Output $base64Signature
    # } catch {
    #     Write-Error $_.Exception.Message
    #     exit 1
    # }
    

#     param (
#     [string]$DataToSign
# )

# $ErrorActionPreference = "Stop"
# $ProgressPreference = 'SilentlyContinue'

# try {
#     $bytesToSign = [System.Text.Encoding]::UTF8.GetBytes($DataToSign)
#     $hashAlgorithm = "SHA256"

#     $cert = Get-ChildItem -Path Cert:\CurrentUser\My | Where-Object {
#         $_.HasPrivateKey -and $_.PrivateKey.CspKeyContainerInfo.Removable
#     } | Select-Object -First 1

#     if (-not $cert) {
#         throw "No suitable USB certificate found."
#     }

#     $csp = $cert.PrivateKey
#     $signedBytes = $csp.SignData($bytesToSign, $hashAlgorithm)
#     $base64Signature = [Convert]::ToBase64String($signedBytes)

#     $certInfo = @{
#         signedData = $base64Signature
#         cnName     = ($cert.Subject -split 'CN=')[1] -split ',' | Select-Object -First 1
#         issuer     = $cert.Issuer
#         serial     = $cert.SerialNumber
#         thumbprint = $cert.Thumbprint
#         validFrom  = $cert.NotBefore
#         validTo    = $cert.NotAfter
#     }

#     $certInfo | ConvertTo-Json -Depth 3
# } catch {
#     Write-Error $_.Exception.Message
#     exit 1
# }


# # Rajendra : runnings 
# param (
#     [string]$DataToSign
#    # [string]$PdfPath  # Optional: currently unused
# )

# $ErrorActionPreference = "Stop"
# $ProgressPreference = 'SilentlyContinue'

# try {
#     $bytesToSign = [System.Text.Encoding]::UTF8.GetBytes($DataToSign)
#     $hashAlgorithm = "SHA256"

#     $cert = Get-ChildItem -Path Cert:\CurrentUser\My | Where-Object {
#         $_.HasPrivateKey -and $_.PrivateKey.CspKeyContainerInfo.Removable
#     } | Select-Object -First 1

#     if (-not $cert) {
#         throw "No suitable USB certificate found."
#     }

#     $csp = $cert.PrivateKey
#     $signedBytes = $csp.SignData($bytesToSign, $hashAlgorithm)
#     $base64Signature = [Convert]::ToBase64String($signedBytes)

#     $cnName = ($cert.Subject -split ',') | Where-Object { $_ -match '^CN=' } | ForEach-Object { ($_ -split '=')[1] }

#     $certInfo = @{
#         signedData = $base64Signature
#         cnName     = $cnName
#         issuer     = $cert.Issuer
#         serial     = $cert.SerialNumber
#         thumbprint = $cert.Thumbprint
#         validFrom  = $cert.NotBefore.ToString("o")
#         validTo    = $cert.NotAfter.ToString("o")
#     }

#     $response = @{
#         status     = 200
#         signedData = $certInfo
#     }

#     $response | ConvertTo-Json -Depth 5
# } catch {
#     $errorResponse = @{
#         status = 500
#         message = $_.Exception.Message
#     }
#     $errorResponse | ConvertTo-Json -Depth 3
#     exit 1
# }


#############################

param (
    [string]$DataToSign,
    [string]$Thumbprint = "",
    [string]$FallbackCnName = "SelfSignedUser"
)

Add-Type -AssemblyName System.Security
Add-Type -AssemblyName System.Security.Cryptography
Add-Type -AssemblyName System.Security.Cryptography.Pkcs
Add-Type -AssemblyName System.Security.Cryptography.X509Certificates

$ErrorActionPreference = "Stop"
$ProgressPreference = 'SilentlyContinue'

try {
    if (-not $DataToSign) {
        throw "DataToSign parameter is empty."
    }

    $bytesToSign = [System.Text.Encoding]::UTF8.GetBytes($DataToSign)

    # Select certificate from USB Token
    $certQuery = Get-ChildItem -Path Cert:\CurrentUser\My | Where-Object {
        $_.HasPrivateKey -and $_.PrivateKey.CspKeyContainerInfo.Removable
    }

    if ($Thumbprint) {
        $cert = $certQuery | Where-Object { $_.Thumbprint -eq $Thumbprint } | Select-Object -First 1
    } else {
        $cert = $certQuery | Select-Object -First 1
    }

    if (-not $cert) {
        throw "No suitable USB certificate found. Ensure a certificate with a private key is available."
    }

    # Extract CN
    $cnName = $FallbackCnName
    if ($cert.Subject -match 'CN=([^,]+)') {
        $cnName = $matches[1]
    }

    # Create ContentInfo
    $content = New-Object System.Security.Cryptography.Pkcs.ContentInfo -ArgumentList (, $bytesToSign)

    # Create SignedCms with Detached Signature
    $cms = New-Object System.Security.Cryptography.Pkcs.SignedCms -ArgumentList ($content, $true)

    # Setup signer
    $signer = New-Object System.Security.Cryptography.Pkcs.CmsSigner $cert
    $signer.IncludeOption = [System.Security.Cryptography.X509Certificates.X509IncludeOption]::EndCertOnly

    # Sign
    $cms.ComputeSignature($signer)
    $signedBytes = $cms.Encode()
    $base64Cms = [Convert]::ToBase64String($signedBytes)

    # Export base cert info
    $certInfo = @{
        signedData       = $base64Cms
        cnName           = $cnName
        issuer           = $cert.Issuer
        serial           = $cert.SerialNumber
        thumbprint       = $cert.Thumbprint
        validFrom        = $cert.NotBefore.ToString("o")
        validTo          = $cert.NotAfter.ToString("o")
    }

    $response = @{
        status     = 200
        signedData = $certInfo
    }

    $response | ConvertTo-Json -Depth 5
} catch {
    $errorResponse = @{
        status  = 500
        message = $_.Exception.Message
        stack   = $_.ScriptStackTrace
    }
    $errorResponse | ConvertTo-Json -Depth 3
    exit 1
}

#################################################





# Rajendra Verma 


# param (
#     [string]$DataToSign,
#     [string]$PdfPath
# )

# $ErrorActionPreference = "Stop"
# $ProgressPreference = 'SilentlyContinue'

# # Initialize variables early to prevent null errors
# $tempDir = [System.IO.Path]::GetTempPath()
# $dataFile = Join-Path $tempDir "dataToSign.txt"
# $sigOutput = Join-Path $tempDir "signature.sig"

# try {
#     # Verify PowerShell version (Windows PowerShell required)
#     if ($PSVersionTable.PSEdition -eq "Core") {
#         throw "This script requires Windows PowerShell (powershell.exe), not PowerShell Core (pwsh.exe)."
#     }

#     # Check for elevation
#     $isElevated = ([Security.Principal.WindowsPrincipal] [Security.Principal.WindowsIdentity]::GetCurrent()).IsInRole([Security.Principal.WindowsBuiltInRole]::Administrator)
#     if (-not $isElevated) {
#         throw "This script requires administrator privileges. Please run PowerShell as an administrator and try again."
#     }

#     if (-not $DataToSign) {
#         throw "DataToSign parameter is empty."
#     }

#     # Paths
#     $cerFile = "D:\digital-signature-middleware-information\certificate.cer"

#     # Write data to sign to a temporary file
#     [System.Text.Encoding]::UTF8.GetBytes($DataToSign) | Set-Content -Path $dataFile -Encoding Byte
#     Write-Host "Data to sign written to: $dataFile"

#     # Import the .cer file as a certificate
#     try {
#         Write-Host "Importing certificate from $cerFile"
#         certutil -addstore My $cerFile | Out-Null
#         if ($LASTEXITCODE -ne 0) {
#             throw "Failed to import certificate from $cerFile. Ensure it's a valid certificate file (.cer) and you have administrator privileges."
#         }
#         Write-Host "Certificate imported successfully."
#     } catch {
#         throw "Error importing certificate: $($_.Exception.Message)"
#     }

#     # Get available CSPs to find the HyperPKI provider
#     $cspList = certutil -csplist | Select-String "Provider Name"
#     $cspName = $null
#     foreach ($line in $cspList) {
#         if ($line -match "HyperPKI") {
#             $cspName = $line.ToString().Split('"')[1]
#             break
#         }
#     }

#     Write-Host "Detected CSP: $cspName"

#     # Find certificate with the specified CSP or any certificate with a private key
#     $cert = $null
#     if ($cspName) {
#         $cert = Get-ChildItem -Path Cert:\CurrentUser\My | Where-Object {
#             $_.HasPrivateKey -and $_.PrivateKey.CspKeyContainerInfo.ProviderName -eq $cspName
#         } | Select-Object -First 1
#     }

#     if (-not $cert) {
#         Write-Host "No certificate found with CSP '$cspName'. Falling back to any certificate with a private key."
#         $cert = Get-ChildItem -Path Cert:\CurrentUser\My | Where-Object {
#             $_.HasPrivateKey
#         } | Select-Object -First 1
#     }

#     if (-not $cert) {
#         throw "No suitable certificate with a private key found in Cert:\CurrentUser\My. Ensure the USB token is inserted and the certificate has an associated private key."
#     }

#     Write-Host "Using certificate: $($cert.Subject)"

#     # Export certificate thumbprint for signing
#     $thumbprint = $cert.Thumbprint
#     Write-Host "Certificate thumbprint: $thumbprint"

#     # Attempt to sign the data file using a vendor-specific tool
#     # Placeholder: Replace with actual HyperPKI signing command
#     try {
#         # Example: VendorTool.exe -sign -data $dataFile -cert $thumbprint -csp "HyperPKI CSP" -out $sigOutput
#         # Replace with the actual command provided by the vendor
#         throw "Vendor-specific signing tool required. Please provide the command or utility for HyperPKI CSP to sign data."
#     } catch {
#         throw "Failed to generate signature. Error: $($_.Exception.Message)"
#     }

#     # Read the signature (assumes vendor tool outputs a PKCS#7 signature)
#     if (-not (Test-Path $sigOutput)) {
#         throw "Signature file not generated at $sigOutput."
#     }
#     $base64Signature = [Convert]::ToBase64String([System.IO.File]::ReadAllBytes($sigOutput))
#     Write-Host "Signature generated: $base64Signature"

#     # Extract certificate details
#     $cnName = ($cert.Subject -split ',') | Where-Object { $_ -match '^CN=' } | ForEach-Object { ($_ -split '=')[1] }

#     $certificateInfo = @{
#         signedData = $base64Signature
#         cnName     = $cnName
#         issuer     = $cert.Issuer
#         serial     = $cert.SerialNumber
#         thumbprint = $cert.Thumbprint
#         validFrom  = $cert.NotBefore.ToString("o")
#         validTo    = $cert.NotAfter.ToString("o")
#         certificateChain = [Convert]::ToBase64String($cert.Export('Cert'))
#     }

#     $response = @{
#         status     = 200
#         signedData = $certificateInfo
#     }

#     $response | ConvertTo-Json -Depth 5
# } catch {
#     $errorResponse = @{
#         status  = 500
#         message = $_.Exception.Message
#         stack   = $_.ScriptStackTrace
#     }
#     $errorResponse | ConvertTo-Json -Depth 3
#     exit 1
# } finally {
#     # Clean up temporary files with null checks
#     if ($dataFile -and (Test-Path $dataFile)) {
#         Remove-Item $dataFile -Force -ErrorAction SilentlyContinue
#     }
#     if ($sigOutput -and (Test-Path $sigOutput)) {
#         Remove-Item $sigOutput -Force -ErrorAction SilentlyContinue
#     }
# }