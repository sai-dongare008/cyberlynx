"use client";

import { useState } from "react";
import type { BlogPost } from "@/lib/blog";
import SecureBootOverlay from "@/components/SecureBootOverlay";
import GlowCursor from "@/components/GlowCursor";
import Navbar from "@/components/Navbar";
import HeroSection from "@/components/HeroSection";
import AboutSection from "@/components/AboutSection";
import SkillsSection from "@/components/SkillsSection";
import ToolsMarquee from "@/components/ToolsMarquee";
import ProjectsSection from "@/components/ProjectsSection";
import CertificationsSection from "@/components/CertificationsSection";
import SecurityLabSection from "@/components/SecurityLabSection";
import BlogSection from "@/components/BlogSection";
import ContactSection from "@/components/ContactSection";
import InteractiveTerminal from "@/components/InteractiveTerminal";

export default function PortfolioShell({ posts }: { posts: BlogPost[] }) {
  const [terminalOpen, setTerminalOpen] = useState(false);

  return (
    <div className="cyber-grid-bg relative min-h-screen bg-black text-white">
      <SecureBootOverlay />
      <GlowCursor />
      <Navbar onOpenTerminal={() => setTerminalOpen(true)} />

      <main id="main-content">
        <HeroSection />
        <AboutSection />
        <SkillsSection />
        <ToolsMarquee />
        <ProjectsSection />
        <CertificationsSection />
        <SecurityLabSection />
        <BlogSection posts={posts} />
        <ContactSection />
      </main>

      <InteractiveTerminal
        open={terminalOpen}
        onOpen={() => setTerminalOpen(true)}
        onClose={() => setTerminalOpen(false)}
      />
    </div>
  );
}
