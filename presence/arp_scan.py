"""Finds the devices on the home WiFi by asking every address "who are you?" (ARP), from a Windows laptop.

A locked, sleeping phone usually still answers ARP, because its WiFi chip replies for it.
No router password and no extra libraries are needed. Assumes the usual home network size (x.x.x.1 to .254).
"""
import ctypes
import socket
import struct
from concurrent.futures import ThreadPoolExecutor


def _ask(ip):
    """Sends one ARP request with Windows' SendARP. Returns the device's address, or None if no answer."""
    mac = ctypes.create_string_buffer(6)
    size = ctypes.c_ulong(6)
    dest = struct.unpack("I", socket.inet_aton(ip))[0]
    if ctypes.windll.iphlpapi.SendARP(dest, 0, mac, ctypes.byref(size)) != 0 or size.value != 6:
        return None
    return ":".join(f"{b:02x}" for b in mac.raw)


def _name(ip):
    try:
        return socket.gethostbyaddr(ip)[0]
    except OSError:
        return ""


def scan(router_ip="192.168.1.1"):
    """Every device that answers now, as {"mac", "name", "ip", "link"}. Takes about 15 seconds."""
    with socket.socket(socket.AF_INET, socket.SOCK_DGRAM) as s:
        s.connect((router_ip, 80))  # sends nothing; only finds which address this laptop has
        me = s.getsockname()[0]
    base = me.rsplit(".", 1)[0]
    ips = [f"{base}.{i}" for i in range(1, 255) if f"{base}.{i}" not in (me, router_ip)]
    with ThreadPoolExecutor(64) as pool:
        answers = [(ip, mac) for ip, mac in zip(ips, pool.map(_ask, ips)) if mac]
        names = list(pool.map(_name, [ip for ip, _ in answers]))
    return [{"mac": mac, "name": name, "ip": ip, "link": "lan"} for (ip, mac), name in zip(answers, names)]
