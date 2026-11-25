"""Connection layer that cannot be tricked into reaching private addresses (SSRF / DNS rebinding).

The URL check in scraper.validate_url resolves the host name once; without this layer httpx would resolve it AGAIN when
connecting, and a hostile DNS server can answer the second time with 127.0.0.1 or a 10.x address. Here the name is
resolved exactly once at connect time, every address is checked, and the socket connects to that checked address.
TLS still verifies the certificate against the original host name (httpcore passes it as server_hostname).
"""

from __future__ import annotations

import ipaddress
import socket
from typing import Any

import anyio
import httpcore
import httpx


def is_private_ip(ip: str) -> bool:
    try:
        addr = ipaddress.ip_address(ip.split("%", 1)[0])
    except ValueError:
        return True
    if isinstance(addr, ipaddress.IPv6Address) and addr.ipv4_mapped:
        addr = addr.ipv4_mapped
    return (addr.is_private or addr.is_loopback or addr.is_link_local or addr.is_reserved or addr.is_multicast
            or addr.is_unspecified)


class SafeBackend(httpcore.AsyncNetworkBackend):
    def __init__(self, inner: httpcore.AsyncNetworkBackend | None = None) -> None:
        self._inner = inner or httpcore.AnyIOBackend()

    async def connect_tcp(self, host: str, port: int, timeout: float | None = None, local_address: str | None = None,
                          socket_options: Any = None) -> httpcore.AsyncNetworkStream:
        try:
            infos = await anyio.getaddrinfo(host, port, type=socket.SOCK_STREAM)
        except OSError as exc:
            raise httpcore.ConnectError(f"could not resolve {host}") from exc
        ips = list(dict.fromkeys(str(i[4][0]) for i in infos))
        if not ips or any(is_private_ip(ip) for ip in ips):
            raise httpcore.ConnectError("refusing to connect to a private or local address")
        # Try every checked address, IPv4 first: many hosts (Render included) cannot reach IPv6, and stopping at the
        # first address made every AI provider unreachable when it happened to be IPv6.
        ips.sort(key=lambda ip: ":" in ip)
        last: Exception | None = None
        for ip in ips:
            try:
                return await self._inner.connect_tcp(ip, port, timeout=timeout, local_address=local_address, socket_options=socket_options)
            except (httpcore.ConnectError, httpcore.ConnectTimeout, OSError) as exc:
                last = exc
        raise httpcore.ConnectError(f"could not connect to {host}") from last

    async def connect_unix_socket(self, path: str, timeout: float | None = None, socket_options: Any = None):
        raise httpcore.ConnectError("unix sockets are not allowed")

    async def sleep(self, seconds: float) -> None:
        await self._inner.sleep(seconds)


def safe_transport() -> httpx.AsyncHTTPTransport:
    transport = httpx.AsyncHTTPTransport()
    old = transport._pool  # httpx 0.28: swap in a pool that uses SafeBackend, keeping its TLS settings
    transport._pool = httpcore.AsyncConnectionPool(ssl_context=old._ssl_context, max_connections=100, max_keepalive_connections=20,
                                                   keepalive_expiry=5.0, http1=True, http2=False, network_backend=SafeBackend())
    return transport
