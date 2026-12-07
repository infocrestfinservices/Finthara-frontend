import React from "react";
import { Helmet } from "react-helmet-async";
import {
  LandingNavbar,
  Hero,
  Stats,
  Features,
  ReportIncludes,
  CTABanner,
  LandingFooter,
} from "@/components/landing";

export default function Home() {
  return (
<>
    <Helmet>
        <title>AI-Powered CMA Reports & Project Reports | Finthara</title>

        <meta
          name="description"
          content="Create bank-ready project reports with AI-generated CMA reports, DSCR, IRR calculations and 5-year financial projections—ready for submission."
        />

        <meta name="robots" content="index, follow" />

        <link
          rel="canonical"
          href="https://www.finthara.com/"
        />

        {/* Open Graph */}
        <meta
          property="og:title"
          content="AI-Powered CMA Reports & Project Reports | Finthara"
        />
        <meta
          property="og:description"
          content="Create bank-ready project reports with AI-generated CMA reports, DSCR, IRR calculations and 5-year financial projections—ready for submission."
        />
        <meta property="og:url" content="https://www.finthara.com/" />
        <meta property="og:type" content="website" />
        <meta
          property="og:image"
          content="https://www.finthara.com/og-image.jpg"
        />

        {/* Twitter */}
        <meta name="twitter:card" content="summary_large_image" />
        <meta
          name="twitter:title"
          content="AI-Powered CMA Reports & Project Reports | Finthara"
        />
        <meta
          name="twitter:description"
          content="Create bank-ready project reports with AI-generated CMA reports, DSCR, IRR calculations and 5-year financial projections—ready for submission."
        />
        <meta
          name="twitter:image"
          content="https://www.finthara.com/og-image.jpg"
        />
      </Helmet>

    <div className="min-h-screen bg-background">
      {/* Theme / hero */}
      <LandingNavbar />
      <Hero />

      {/* Information sections — what Finthara offers, in order.
          LogoMarquee, Industries and Testimonials were dropped: the hero's
          own industries strip and capability banner already cover that
          ground, so those sections were pure repetition. HowItWorks (with
          the live chat demo) now lives only on its own dedicated page. */}
      <Features />         {/* Why Finthara — core capabilities */}
      <ReportIncludes />   {/* What's inside every report — deliverables */}

      {/* Proof & conversion */}
      <Stats />
      <CTABanner />
      <LandingFooter />
    </div>
    </>
  );
}
