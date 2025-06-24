#     # **
#     #  * @ Developed By : Engineer Rajendra Verma 
#     #  * script : @middleware can run and connect with USB DSC DEVICE 
#     #  * microservices directional connection between localMachines and USB DSC DEVICE 
#     #  *  
#     #  * @E_MUDRA connection 
#     #  * 
#     #  * @ npm install 
#     #  * @ npm start 
#     #  * 
#     #  * 
#     #  */

#     # param (
#     #     [string]$DataToSign
#     # )

#     # $ErrorActionPreference = "Stop"
#     # $ProgressPreference = 'SilentlyContinue'

#     # try {
#     #     $bytesToSign = [System.Text.Encoding]::UTF8.GetBytes($DataToSign)
#     #     $hashAlgorithm = "SHA256"

#     #     $cert = Get-ChildItem -Path Cert:\CurrentUser\My | Where-Object {
#     #         $_.HasPrivateKey -and $_.PrivateKey.CspKeyContainerInfo.Removable
#     #     } | Select-Object -First 1

#     #     if (-not $cert) {
#     #         throw "No suitable USB certificate found."
#     #     }

#     #     $csp = $cert.PrivateKey
#     #     $signedBytes = $csp.SignData($bytesToSign, $hashAlgorithm)
#     #     $base64Signature = [Convert]::ToBase64String($signedBytes)

#     #     Write-Output $base64Signature
#     # } catch {
#     #     Write-Error $_.Exception.Message
#     #     exit 1
#     # }
    

# #     param (
# #     [string]$DataToSign
# # )

# # $ErrorActionPreference = "Stop"
# # $ProgressPreference = 'SilentlyContinue'

# # try {
# #     $bytesToSign = [System.Text.Encoding]::UTF8.GetBytes($DataToSign)
# #     $hashAlgorithm = "SHA256"

# #     $cert = Get-ChildItem -Path Cert:\CurrentUser\My | Where-Object {
# #         $_.HasPrivateKey -and $_.PrivateKey.CspKeyContainerInfo.Removable
# #     } | Select-Object -First 1

# #     if (-not $cert) {
# #         throw "No suitable USB certificate found."
# #     }

# #     $csp = $cert.PrivateKey
# #     $signedBytes = $csp.SignData($bytesToSign, $hashAlgorithm)
# #     $base64Signature = [Convert]::ToBase64String($signedBytes)

# #     $certInfo = @{
# #         signedData = $base64Signature
# #         cnName     = ($cert.Subject -split 'CN=')[1] -split ',' | Select-Object -First 1
# #         issuer     = $cert.Issuer
# #         serial     = $cert.SerialNumber
# #         thumbprint = $cert.Thumbprint
# #         validFrom  = $cert.NotBefore
# #         validTo    = $cert.NotAfter
# #     }

# #     $certInfo | ConvertTo-Json -Depth 3
# # } catch {
# #     Write-Error $_.Exception.Message
# #     exit 1
# # }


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

#     $certInfo | ConvertTo-Json -Depth 3
# } catch {
#     Write-Error $_.Exception.Message
#     exit 1
# }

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

#     $certInfo | ConvertTo-Json -Depth 3
# } catch {
#     Write-Error $_.Exception.Message
#     exit 1
# }
param (
    [string]$DataToSign
)

$ErrorActionPreference = "Stop"
$ProgressPreference = 'SilentlyContinue'

try {
    $bytesToSign = [System.Text.Encoding]::UTF8.GetBytes($DataToSign)
    $hashAlgorithm = "SHA256"

    $cert = Get-ChildItem -Path Cert:\CurrentUser\My | Where-Object {
        $_.HasPrivateKey -and $_.PrivateKey.CspKeyContainerInfo.Removable
    } | Select-Object -First 1

    if (-not $cert) {
        throw "No suitable USB certificate found."
    }

    $csp = $cert.PrivateKey
    $signedBytes = $csp.SignData($bytesToSign, $hashAlgorithm)
    $base64Signature = [Convert]::ToBase64String($signedBytes)

    $certInfo = @{
        signedData = $base64Signature
        cnName     = ($cert.Subject -split 'CN=')[1] -split ',' | Select-Object -First 1
        issuer     = $cert.Issuer
        serial     = $cert.SerialNumber
        thumbprint = $cert.Thumbprint
        validFrom  = $cert.NotBefore.ToString("o") # ISO 8601 format
        validTo    = $cert.NotAfter.ToString("o")  # ISO 8601 format
    }

    $certInfo | ConvertTo-Json -Depth 3
} catch {
    Write-Error $_.Exception.Message
    exit 1
}
