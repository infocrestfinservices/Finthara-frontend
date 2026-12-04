import React from "react";
import {
  LandingNavbar,
  Pricing,
  TeamContact,
  CTABanner,
  LandingFooter,
} from "@/components/landing";

export default function PricingPage() {
  return (
    <>
    <Helmet>
            <title>Finthara Pricing | CMA Report Generator Plans</title>
    
            <meta
              name="description"
              content="Explore Finthara pricing plans for AI-powered CMA reports and bank-ready project reports. Choose a plan to generate financial projections, DSCR and IRR reports."
            />
    
            <meta name="robots" content="index, follow" />
    
            <link
              rel="canonical"
              href="https://www.finthara.com/"
            />
    
            {/* Open Graph */}
            <meta
              property="og:title"
              content="Finthara Pricing | CMA Report Generator Plans"
            />
            <meta
              property="og:description"
              content="Explore Finthara pricing plans for AI-powered CMA reports and bank-ready project reports. Choose a plan to generate financial projections, DSCR and IRR reports."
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
              content="Finthara Pricing | CMA Report Generator Plans"
            />
            <meta
              name="twitter:description"
              content="Explore Finthara pricing plans for AI-powered CMA reports and bank-ready project reports. Choose a plan to generate financial projections, DSCR and IRR reports."
            />
            <meta
              name="twitter:image"
              content="https://www.finthara.com/og-image.jpg"
            />
          </Helmet>
    <div className="min-h-screen bg-background">
      <LandingNavbar />

      {/* Page header — compact so the pricing cards sit up front */}
      <section className="relative overflow-hidden">
        <div className="absolute inset-0 bg-gradient-to-br from-primary/5 via-background to-emerald-500/5 pointer-events-none" />
        <div className="relative max-w-6xl mx-auto px-4 sm:px-6 pt-10 pb-6 sm:pt-12 sm:pb-8 text-center">
          <p className="text-primary text-xs font-semibold uppercase tracking-widest mb-2">Pricing</p>
          <h2 className="text-3xl sm:text-4xl font-heading font-bold tracking-tight">
            Simple, transparent <span className="text-primary">pricing</span>
          </h2>
          <p className="text-muted-foreground mt-3 max-w-xl mx-auto leading-relaxed">
            Pay once for a single report, or subscribe for 20 reports a month with team seats. No hidden fees.
          </p>
        </div>
      </section>

      <Pricing showHeader={false} />
      <TeamContact />
      <CTABanner />
      <LandingFooter />
    </div>
    </>
  );
}
