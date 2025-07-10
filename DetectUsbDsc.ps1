$ErrorActionPreference = "Stop"
$ProgressPreference = 'SilentlyContinue'

try {
    function Test-UsbDsc {
        # Finds first removable certificate with private key (USB DSC)
        $cert = Get-ChildItem -Path Cert:\CurrentUser\My | Where-Object {
            $_.HasPrivateKey -and $_.PrivateKey.CspKeyContainerInfo.Removable
        } | Select-Object -First 1
        return $cert
    }

    $usbDsc = Test-UsbDsc

    if ($usbDsc) {
        $output = @{
            status = "success"
            message = "USB DSC Found"
            cnName = ($usbDsc.Subject -split 'CN=')[1] -split ',' | Select-Object -First 1
        }
        $output | ConvertTo-Json -Depth 3
        exit 0
    } else {
        $output = @{
            status = "error"
            message = "No USB DSC Found"
        }
        $output | ConvertTo-Json -Depth 3
        exit 1
    }
} catch {
    $output = @{
        status = "error"
        message = $_.Exception.Message
    }
    $output | ConvertTo-Json -Depth 3
    exit 1
}
