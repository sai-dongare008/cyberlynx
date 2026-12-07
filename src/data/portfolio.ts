export interface TimelineItem {
  id: string;
  period: string;
  title: string;
  description: string;
  isPlaceholder?: boolean;
}

export interface SkillNode {
  id: string;
  name: string;
  category: string;
  summary: string;
  focusAreas: string[];
  accent: "orange" | "blue";
}

export interface ToolItem {
  name: string;
  category: string;
  usage: string;
}

export interface ProjectItem {
  id: string;
  title: string;
  tag: string;
  problem: string;
  approach: string;
  result: string;
  stack: string[];
  githubUrl: string;
  isPlaceholder: boolean;
}

export interface CertificationItem {
  id: string;
  title: string;
  issuer: string;
  status: string;
  credentialNote: string;
  isPlaceholder: boolean;
}

export interface PhishingScenario {
  id: string;
  subject: string;
  senderName: string;
  senderEmail: string;
  previewBody: string;
  ctaText: string;
  ctaUrl: string;
  isPhishing: boolean;
  redFlags: string[];
  explanation: string;
}

export const SITE_PROFILE = {
  name: "SAI DONGARE",
  displayName: "Sai Dongare",
  role: "[Your Role — e.g., Cybersecurity Analyst / Penetration Tester]",
  headline: "Protect Your Data",
  location: "[Your City, Country]",
  email: "your-email@example.com",
  linkedinUrl: "https://linkedin.com/in/your-linkedin-handle",
  githubUrl: "https://github.com/your-github-handle",
  resumePath: "/Sai-Dongare-Resume-Placeholder.txt",
  aboutStory: [
    "[Placeholder Story Paragraph 1] Share what sparked your curiosity in cybersecurity—whether it was dissecting how networks communicate, solving your first CTF challenge, or hardening systems against real-world threats.",
    "[Placeholder Story Paragraph 2] Describe your current focus across defensive monitoring, offensive testing, and building practical security tooling. Replace this text and the portrait frame with your authentic background.",
  ],
};

export const LEARNING_TIMELINE: TimelineItem[] = [
  {
    id: "phase-1",
    period: "[Phase 01 · Year]",
    title: "Networking & Linux Foundations",
    description:
      "[Placeholder] Mastered TCP/IP packet flow, DNS, HTTP internals, bash scripting, and Linux system administration.",
    isPlaceholder: true,
  },
  {
    id: "phase-2",
    period: "[Phase 02 · Year]",
    title: "Web Security & CTF Practice",
    description:
      "[Placeholder] Practiced OWASP Top 10 exploitation and remediation, request interception in Burp Suite, and Capture The Flag labs.",
    isPlaceholder: true,
  },
  {
    id: "phase-3",
    period: "[Phase 03 · Year]",
    title: "SOC Monitoring & Incident Response",
    description:
      "[Placeholder] Built detection rules, analyzed PCAPs in Wireshark, triaged alerts in Splunk, and documented response playbooks.",
    isPlaceholder: true,
  },
  {
    id: "phase-4",
    period: "[Current · Present]",
    title: "Applied Security Engineering",
    description:
      "[Placeholder] Developing Python security automation, threat hunting labs, and open-source defensive utilities.",
    isPlaceholder: true,
  },
];

export const SKILLS_DATA: SkillNode[] = [
  {
    id: "network-security",
    name: "Network Security",
    category: "Infrastructure Defense",
    summary:
      "Packet-level traffic inspection, firewall rule design, segmentation, and anomaly detection.",
    focusAreas: ["TCP/IP & DNS Analysis", "Firewall & ACL Hardening", "PCAP Forensics"],
    accent: "blue",
  },
  {
    id: "web-security",
    name: "Web Security",
    category: "Application Security",
    summary:
      "Identifying and remediating OWASP Top 10 flaws including XSS, SQLi, SSRF, and auth bypasses.",
    focusAreas: ["OWASP Top 10", "CSP & Security Headers", "API Auth Testing"],
    accent: "orange",
  },
  {
    id: "linux",
    name: "Linux",
    category: "Systems & Hardening",
    summary:
      "Server hardening, permissions auditing, systemd service security, and shell automation.",
    focusAreas: ["Privilege Auditing", "Bash Scripting", "SSH & Kernel Hardening"],
    accent: "blue",
  },
  {
    id: "python",
    name: "Python",
    category: "Security Automation",
    summary:
      "Writing custom scanners, log parsers, IOC enrichment scripts, and cryptographic helpers.",
    focusAreas: ["Log Parsers", "API Automation", "Rapid Prototyping"],
    accent: "orange",
  },
  {
    id: "soc-monitoring",
    name: "SOC Monitoring",
    category: "Blue Team Operations",
    summary:
      "SIEM correlation, alert triage, false-positive tuning, and threat indicator mapping.",
    focusAreas: ["SIEM Queries", "Alert Triage", "MITRE ATT&CK Mapping"],
    accent: "blue",
  },
  {
    id: "incident-response",
    name: "Incident Response",
    category: "Containment & Recovery",
    summary:
      "Structured containment, evidence preservation, root-cause timelines, and post-incident hardening.",
    focusAreas: ["Triage Playbooks", "Artifact Collection", "Root Cause Analysis"],
    accent: "orange",
  },
];

export const TOOLS_DATA: ToolItem[] = [
  {
    name: "Wireshark",
    category: "Packet Analysis",
    usage: "Deep protocol inspection & PCAP forensics",
  },
  {
    name: "Nmap",
    category: "Network Discovery",
    usage: "Port scanning, service enumeration & NSE checks",
  },
  {
    name: "Burp Suite",
    category: "Web App Testing",
    usage: "HTTP proxy interception & vulnerability testing",
  },
  {
    name: "Splunk",
    category: "SIEM & Log Analytics",
    usage: "Event correlation, dashboards & threat hunting",
  },
  {
    name: "Kali Linux",
    category: "Security OS",
    usage: "Penetration testing & lab assessment toolkit",
  },
];

export const PROJECTS_DATA: ProjectItem[] = [
  {
    id: "packet-sentinel",
    title: "[Placeholder] NetPulse PCAP Triage Tool",
    tag: "Network Security · Python",
    problem:
      "Manual review of large packet captures during lab exercises slows down identification of beaconing, cleartext credentials, and anomalous DNS queries.",
    approach:
      "Built a modular Python & Scapy parser that extracts DNS/HTTP metadata, flags high-entropy subdomains, and outputs structured JSON triage summaries.",
    result:
      "[Placeholder Result: Replace with your measured outcome, e.g., automated triage across sample lab PCAPs and published clean CLI documentation.]",
    stack: ["Python", "Wireshark", "PCAP", "CLI"],
    githubUrl: "https://github.com/your-github-handle/project-placeholder-1",
    isPlaceholder: true,
  },
  {
    id: "mini-soc-pipeline",
    title: "[Placeholder] Home-Lab Mini-SOC & Alerting",
    tag: "SOC Monitoring · Splunk",
    problem:
      "Simulated brute-force and web scanning events across Linux hosts lacked centralized visibility and repeatable alert correlation.",
    approach:
      "Configured log forwarding into Splunk, mapped Linux auth and web access logs to MITRE ATT&CK techniques, and authored detection searches.",
    result:
      "[Placeholder Result: Replace with your actual lab architecture notes, screenshots, and documented detection rules.]",
    stack: ["Splunk", "Linux", "Syslog", "MITRE ATT&CK"],
    githubUrl: "https://github.com/your-github-handle/project-placeholder-2",
    isPlaceholder: true,
  },
  {
    id: "header-audit-cli",
    title: "[Placeholder] Web Header & CSP Auditor",
    tag: "Web Security · TypeScript",
    problem:
      "Modern web apps often deploy permissive Content Security Policies or omit HSTS and framing protections without continuous checks.",
    approach:
      "Created a lightweight auditor that inspects HTTP response headers, flags risky CSP directives like unsafe-eval or wildcard origins, and suggests hardened configs.",
    result:
      "[Placeholder Result: Replace with your real test coverage, demo repository, and findings from your own apps.]",
    stack: ["TypeScript", "HTTP", "CSP", "OWASP"],
    githubUrl: "https://github.com/your-github-handle/project-placeholder-3",
    isPlaceholder: true,
  },
];

export const CERTIFICATIONS_DATA: CertificationItem[] = [
  {
    id: "cert-1",
    title: "[Placeholder Certification 1 — e.g., CompTIA Security+]",
    issuer: "[Issuing Organization]",
    status: "[Status: Earned / In Progress — Edit Date]",
    credentialNote:
      "Replace this card with your verified certification title, credential ID, and verification URL.",
    isPlaceholder: true,
  },
  {
    id: "cert-2",
    title: "[Placeholder Certification 2 — e.g., INE eJPT / BTL1]",
    issuer: "[Issuing Organization]",
    status: "[Status: Planned / Completed — Edit Date]",
    credentialNote:
      "Add hands-on practical certifications or completed security learning paths you have genuinely earned.",
    isPlaceholder: true,
  },
  {
    id: "achievement-1",
    title: "[Placeholder Achievement — CTF / Lab Milestone]",
    issuer: "[Platform — e.g., TryHackMe / Hack The Box]",
    status: "[Rank or Milestone Placeholder]",
    credentialNote:
      "Do not invent rankings—insert your real profile link, completed rooms, or competition placements.",
    isPlaceholder: true,
  },
];

export const DAILY_CYBER_TIPS: { title: string; detail: string; tag: string }[] = [
  {
    title: "Use a password manager + unique 16+ char passphrases",
    detail:
      "Credential stuffing fails when every service gets a unique, high-entropy password.",
    tag: "Identity",
  },
  {
    title: "Prefer phishing-resistant MFA (FIDO2 / passkeys)",
    detail:
      "Hardware keys and passkeys bind authentication to the exact domain, blocking adversary-in-the-middle proxies.",
    tag: "Auth",
  },
  {
    title: "Inspect sender domains, not display names",
    detail:
      "Attackers spoof friendly display names effortlessly—always verify the full envelope domain and Reply-To header.",
    tag: "Phishing",
  },
  {
    title: "Audit browser extensions and OAuth app grants",
    detail:
      "Third-party OAuth tokens and over-privileged extensions persist even after you change your password.",
    tag: "Hygiene",
  },
  {
    title: "Verify checksums before running downloaded binaries",
    detail:
      "Compare SHA-256 hashes published by official maintainers before executing installers or ISO images.",
    tag: "Integrity",
  },
  {
    title: "Apply least privilege on cloud & SSH keys",
    detail:
      "Scope API tokens to minimum permissions, set short expirations, and disable password-based SSH login.",
    tag: "Hardening",
  },
  {
    title: "Keep offline, tested backups (3-2-1 rule)",
    detail:
      "Ransomware resilience depends on immutable or air-gapped backups you have actually practiced restoring.",
    tag: "Resilience",
  },
];

export const PHISHING_SCENARIOS: PhishingScenario[] = [
  {
    id: "phish-1",
    subject: "URGENT: Your Corporate SSO Session Expires in 2 Hours",
    senderName: "IT Security Helpdesk",
    senderEmail: "support@micros0ft-auth-verify.com",
    previewBody:
      "We detected an unverified login from Frankfurt. Re-authenticate immediately using the portal below or your account will be locked.",
    ctaText: "Verify SSO Credentials Now",
    ctaUrl: "https://micros0ft-auth-verify.com/login?token=8841",
    isPhishing: true,
    redFlags: [
      "Typosquatted domain: 'micros0ft' uses a zero instead of 'o'",
      "Artificial urgency ('Expires in 2 Hours' / account lock threat)",
      "External verification link rather than your official corporate domain",
    ],
    explanation:
      "Classic credential-harvesting phish combining lookalike domain spoofing (0 for o) with urgent fear tactics.",
  },
  {
    id: "phish-2",
    subject: "GitHub: A new passkey was added to your account",
    senderName: "GitHub",
    senderEmail: "noreply@github.com",
    previewBody:
      "A new passkey named 'Work YubiKey' was recently added to your account. If you made this change, no action is needed. To review security events, open github.com/settings/security directly.",
    ctaText: "Review Security Log",
    ctaUrl: "https://github.com/settings/security",
    isPhishing: false,
    redFlags: [],
    explanation:
      "Legitimate notification: authentic sender domain (github.com), official HTTPS destination path, no urgent credential demand, and clear non-coercive guidance.",
  },
  {
    id: "phish-3",
    subject: "Invoice #INV-9042 Overdue — Wire Transfer Remittance Updated",
    senderName: "Vendor Billing Dept",
    senderEmail: "billing@acme-supplies.co",
    previewBody:
      "Our primary bank account is undergoing an audit. Please remit today's invoice payment to our temporary routing number attached in the HTML form.",
    ctaText: "Download Remittance_Form.html",
    ctaUrl: "https://storage-cdn-files.example.net/Remittance_Form.html",
    isPhishing: true,
    redFlags: [
      "Sudden change of bank/wire details over email (Business Email Compromise)",
      "HTML attachment hosted on an unrelated external domain",
      "Lookalike '.co' TLD instead of verified vendor domain",
    ],
    explanation:
      "High-risk BEC / HTML smuggling attempt. Always verify payment changes via a known trusted phone number, never email.",
  },
  {
    id: "phish-4",
    subject: "Action Required: Shared Document 'Q4_Compensation_Review.pdf'",
    senderName: "HR Portal (via DocuShare)",
    senderEmail: "alerts@docushare-notify.info",
    previewBody:
      "A confidential compensation file was shared with you. Sign in with your email password to decrypt the PDF viewer.",
    ctaText: "Open Encrypted PDF",
    ctaUrl: "https://login.docushare-notify.info/oauth/office",
    isPhishing: true,
    redFlags: [
      "Lure using sensitive topic ('Compensation Review') to provoke clicks",
      "Asks for email password to 'decrypt' a document on an untrusted '.info' domain",
      "Suspicious /oauth/office path mimicking Microsoft 365 login",
    ],
    explanation:
      "Phishing lure leveraging curiosity and authority to steal corporate OAuth/email credentials.",
  },
];
