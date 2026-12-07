---
title: "[Template] CTF Write-Up: JWT Algorithm Confusion & Hardening"
date: "2026-01-22"
category: "CTF Write-Up"
readTime: "5 min read"
excerpt: "Sample web security write-up covering asymmetric-to-symmetric JWT verification bugs and how to prevent them in production."
tags: ["Web Security", "CTF", "JWT", "Burp Suite"]
isSample: true
---

> **Template Notice:** Replace this sample write-up with your own CTF walkthroughs (only publish write-ups for retired/authorized challenges).

## Vulnerability Summary

When a backend signs JSON Web Tokens (JWTs) using `RS256` (asymmetric RSA) but fails to pin the expected algorithm during verification, an attacker with access to the public key may trick a naive verifier into validating an `HS256` token signed with that public key string as the HMAC secret.

## Lab Inspection Workflow

1. Intercept the session cookie or `Authorization: Bearer` header in **Burp Suite**.
2. Decode the header segment:
   ```json
   {
     "alg": "RS256",
     "typ": "JWT"
   }
   ```
3. Check whether the application exposes `/jwks.json` or an asymmetric public key endpoint.

## Defensive Remediation

- **Explicitly pin accepted algorithms** in your verification call (e.g., `algorithms: ["RS256"]`).
- Reject `alg: "none"` tokens unconditionally.
- Keep verification secrets and public keys strictly separated by key type.
