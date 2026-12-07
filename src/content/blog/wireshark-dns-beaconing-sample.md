---
title: "[Template] Dissecting Suspicious DNS Beaconing with Wireshark"
date: "2026-02-14"
category: "Network Forensics"
readTime: "6 min read"
excerpt: "Sample blue-team write-up demonstrating display filters, DNS entropy checks, and timeline reconstruction from a lab PCAP."
tags: ["Wireshark", "DNS", "Blue Team", "PCAP"]
isSample: true
---

> **Template Notice:** This is a sample Markdown article included to showcase the blog & CTF write-up engine. Replace the frontmatter and body with your own lab notes or CTF write-ups.

## Scenario Overview

During simulated network monitoring, an internal workstation begins issuing periodic `TXT` and `A` DNS lookups toward an unfamiliar external domain every 45 seconds.

## Useful Wireshark Display Filters

Start by isolating DNS traffic and filtering out standard local multicast noise:

```text
dns && !mdns && !llmnr
```

To inspect unusually long subdomain labels often associated with DNS tunneling:

```text
dns.qry.name.len > 45
```

## Key Indicators to Document

1. **Query Frequency & Jitter:** Automated C2 beacons often exhibit tight periodic intervals even when jitter is configured.
2. **Record Types:** High volumes of `TXT`, `NULL`, or `CNAME` queries to a single apex domain warrant immediate inspection.
3. **High Subdomain Entropy:** Encoded payloads look like random hex or Base32 strings (e.g., `9f8a7c12d3.example-c2.invalid`).

## Containment Steps

- Isolate the host at the firewall or EDR level while preserving volatile memory if required.
- Block the resolved domain/IP indicators and hunt across SIEM logs (`Splunk`) for other hosts querying the same apex domain.
