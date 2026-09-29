


import asyncio
import subprocess
import platform
import sys

try:
    from bleak import BleakScanner
except ImportError:
    print("The 'bleak' library is required for Bluetooth scanning.")
    print("Please install it using: pip install bleak")
    sys.exit(1)

async def scan_bluetooth():
    """Scans for nearby Bluetooth Low Energy (BLE) devices."""
    print("\n" + "="*50)
    print("🔍 SCANNING FOR BLUETOOTH DEVICES...")
    print("="*50)
    try:
        # Scans for 5 seconds. You can increase the timeout if needed.
        devices = await BleakScanner.discover(timeout=5.0)

        if not devices:
            print("No Bluetooth devices found nearby.")
        else:
            for d in devices:
                # d.address represents the MAC address on Windows/Linux, and UUID on macOS
                print(f"ID: {d.address} | Name: {d.name or 'Unknown Device'}")

    except Exception as e:
        print(f"Bluetooth scan failed. Make sure Bluetooth is turned on. Error: {e}")

def scan_wifi():
    """Scans for nearby Wi-Fi Access Points and their BSSIDs (MAC addresses)."""
    print("\n" + "="*50)
    print("🔍 SCANNING FOR WI-FI NETWORKS...")
    print("="*50)

    os_name = platform.system()
    try:
        if os_name == "Windows":
            # 'mode=bssid' forces Windows to show the MAC addresses of the routers
            cmd = "netsh wlan show networks mode=bssid"
            output = subprocess.check_output(cmd, shell=True, text=True)
            print(output)

        elif os_name == "Linux":
            # nmcli is standard on most modern Linux distros
            cmd = "nmcli -f BSSID,SSID,SIGNAL dev wifi list"
            output = subprocess.check_output(cmd, shell=True, text=True)
            print(output)

        elif os_name == "Darwin": # macOS
            # Uses the hidden built-in airport utility on macOS
            cmd = "/System/Library/PrivateFrameworks/Apple80211.framework/Versions/Current/Resources/airport -s"
            output = subprocess.check_output(cmd, shell=True, text=True)
            print(output)

        else:
            print(f"Wi-Fi scanning is not currently implemented for {os_name}.")

    except subprocess.CalledProcessError as e:
        print(f"Failed to scan Wi-Fi. Ensure Wi-Fi is enabled. Error: {e}")
    except FileNotFoundError:
        print("The required system command for Wi-Fi scanning was not found on your machine.")

if __name__ == "__main__":
    # 1. Run the Wi-Fi scan (Synchronous)
    scan_wifi()

    # 2. Run the Bluetooth scan (Asynchronous)
    asyncio.run(scan_bluetooth())