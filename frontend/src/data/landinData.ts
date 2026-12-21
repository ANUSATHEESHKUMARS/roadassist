import type { LandingPageData } from "@/types/landing";

export const mockLandingData: LandingPageData = {
  nav: {
    brandName: "RoadAssist",
    links: [
      { label: "Services", href: "#services" },
      { label: "How It Works", href: "#how-it-works" },
      { label: "Vehicles", href: "#vehicles" },
      { label: "Why Us", href: "#why-roadassist" },
      { label: "Accounts", href: "#membership" },
    ],
    loginButton: { label: "Sign In", href: "/login" },
    ctaButton: { label: "Get Assistance", href: "/register", isPrimary: true },
  },
  hero: {
    headlineBadge: "Roadside & Scheduled Mechanic Platform",
    title: "When the road stops,",
    titleAccent: "help keeps moving.",
    description:
      "Request roadside assistance, discover available mechanics, schedule vehicle services, and track every repair step with transparent digital estimates.",
    primaryButton: {
      label: "Request Emergency Assist",
      href: "/user/emergency",
      isPrimary: true,
    },
    secondaryButton: {
      label: "Explore Services",
      href: "#services",
      isPrimary: false,
    },
  },
  services: {
    heading: "Engineered Recovery Systems",
    subheading:
      "Roadside emergency assistance and scheduled mechanic services designed for clarity from request to completion.",
    items: [
      {
        id: "srv-1",
        slotKey: "landing-service-emergency-assist",
        title: "Emergency Roadside Assist",
        description:
          "Request immediate roadside help, broadcast your service location, and connect with nearby mechanics.",
        iconName: "ShieldAlert",
        link: "/user/emergency",
        isFeatured: true,
      },
      {
        id: "srv-2",
        slotKey: "landing-service-ev-support",
        title: "Electric Vehicle Support",
        description:
          "Connect with mechanics approved for electric vehicle diagnostics, battery checks, and troubleshooting.",
        iconName: "Wrench",
        link: "/user/book-service",
      },
      {
        id: "srv-3",
        slotKey: "landing-service-towing",
        title: "Vehicle Recovery & Transport",
        description:
          "Coordinate safe roadside recovery and workshop transport when on-site repairs are not practical.",
        iconName: "Wrench",
        link: "/user/emergency",
      },
      {
        id: "srv-4",
        slotKey: "landing-service-mechanical-triage",
        title: "On-Site Mechanical Help",
        description:
          "Schedule mechanics for routine inspections, brake checks, battery replacements, and tire issues.",
        iconName: "Wrench",
        link: "/user/book-service",
      },
    ],
  },
  howItWorks: {
    heading: "Structured Assistance Workflow",
    subheading:
      "Four clear steps connecting vehicle owners with approved mechanics.",
    steps: [
      {
        step: "01",
        slotKey: "landing-how-step-01",
        title: "Select Enrolled Vehicle",
        description:
          "Choose your car, motorcycle, EV, or commercial vehicle from your registered RoadAssist garage.",
        iconName: "Car",
      },
      {
        step: "02",
        slotKey: "landing-how-step-02",
        title: "Share Location & Issue",
        description:
          "Pin your service location, describe the issue, and attach photos so mechanics arrive prepared.",
        iconName: "MapPin",
      },
      {
        step: "03",
        slotKey: "landing-how-step-03",
        title: "Connect With Mechanics",
        description:
          "Discover available mechanics matched by vehicle category, location, and schedule availability.",
        iconName: "Cpu",
      },
      {
        step: "04",
        slotKey: "landing-how-step-04",
        title: "Track & Complete Service",
        description:
          "Review digital inspection estimates, approve repairs, track progress, and view your service report.",
        iconName: "CheckCircle",
      },
    ],
  },
  vehicles: {
    heading: "Multi-Vehicle Platform Support",
    subheading:
      "Manage automobiles, motorcycles, EVs, and commercial units in one garage.",
    categories: [
      {
        id: "cat-car",
        slotKey: "landing-vehicle-automobile",
        name: "Automobiles & SUVs",
        tagline: "Daily Commuters & Family Cars",
        description:
          "Emergency assistance and scheduled slot bookings for cars, sedans, hatchbacks, and SUVs.",
        specs: ["Vehicle Profile Storage", "Scheduled Bookings", "Digital Service Reports"],
      },
      {
        id: "cat-bike",
        slotKey: "landing-vehicle-motorcycle",
        name: "Motorcycles & Two-Wheelers",
        tagline: "Commuter & Touring Bikes",
        description:
          "Connect with two-wheeler mechanics for emergency breakdowns or planned maintenance.",
        specs: ["Location Broadcast", "Category Matching", "Verified Repairs"],
      },
      {
        id: "cat-ev",
        slotKey: "landing-vehicle-ev",
        name: "Electric Vehicles (EV)",
        tagline: "Electric Mobility Support",
        description:
          "Enroll EV profiles and match with mechanics specialized in EV diagnostics and maintenance.",
        specs: ["EV Profile Support", "AI Issue Guidance", "Estimate Pre-Approval"],
      },
      {
        id: "cat-auto",
        slotKey: "landing-vehicle-commercial",
        name: "Commercial & Fleet Vehicles",
        tagline: "Utility & Delivery Transport",
        description:
          "Manage multiple commercial vehicles, track active requests, and review historical invoices.",
        specs: ["Multi-Vehicle Garage", "Service History Logs", "Secure Online Payments"],
      },
    ],
  },
  emergency: {
    badge: "Emergency Dispatch",
    heading: "Need help on the road? Request emergency assistance.",
    description:
      "Submit your location and issue details in one flow to notify nearby available mechanics and track your assigned technician live.",
    bullets: [
      "Pinpoint map location sharing for faster arrival",
      "Live technician tracking, chat, and status updates",
      "Itemized inspection estimates before repairs start",
    ],
    button: {
      label: "Request Emergency Assist",
      href: "/user/emergency",
      isPrimary: true,
    },
  },
  whyRoadAssist: {
    badge: "Platform Highlights",
    heading: "Built for transparent roadside and scheduled service.",
    description:
      "RoadAssist connects drivers and mechanics with live status updates, digital estimates, and verified service records.",
    stats: [
      { metric: "GPS", label: "Live Location Tracking" },
      { metric: "Digital", label: "Itemized Estimates" },
      { metric: "Verified", label: "Mechanic Reviews" },
      { metric: "Unified", label: "Service History" },
    ],
    features: [
      {
        id: "f1",
        title: "Approved Mechanics",
        description:
          "Mechanics submit documentation and specialization details for review before accepting requests.",
        iconName: "ShieldCheck",
      },
      {
        id: "f2",
        title: "Live GPS Patrol Radar",
        description:
          "Track your assigned mechanic approaching on the live map during active emergency requests.",
        iconName: "Navigation",
      },
      {
        id: "f3",
        title: "Estimate Pre-Approval",
        description:
          "Inspect itemized labour and parts estimates and approve or reject work directly in the app.",
        iconName: "FileCheck",
      },
      {
        id: "f4",
        title: "Multi-Vehicle Digital Garage",
        description:
          "Store vehicle details, view past service reports, and manage scheduled or emergency bookings.",
        iconName: "Layers",
      },
    ],
  },
  premium: {
    badge: "Accounts & Access",
    heading: "Get started with RoadAssist",
    tagline:
      "Create your driver account to store vehicles, schedule mechanics, or request emergency roadside assistance.",
    priceDescriptor: "Transparent per-service charges with digital receipts",
    benefits: [
      "Request emergency roadside assistance whenever needed",
      "Discover available mechanics and book scheduled service slots",
      "Approve itemized digital inspection estimates online",
      "Track active requests and inspect service completion reports",
      "Use the AI Vehicle Assistant for quick troubleshooting context",
    ],
    ctaButton: {
      label: "Create Account",
      href: "/register",
      isPrimary: true,
    },
  },
  finalCta: {
    heading: "Ready when you need mechanical assistance.",
    description:
      "Register your vehicles today to request emergency assistance or schedule a mechanic visit with transparent digital billing.",
    primaryButton: {
      label: "Request Emergency Assist",
      href: "/user/emergency",
      isPrimary: true,
    },
    secondaryButton: {
      label: "Sign In",
      href: "/login",
      isPrimary: false,
    },
  },
  footer: {
    brandDescription:
      "Digital roadside assistance and scheduled vehicle service platform connecting drivers with approved mechanics.",
    linkGroups: [
      {
        title: "Platform",
        links: [
          { label: "Emergency Assist", href: "#emergency" },
          { label: "Services", href: "#services" },
          { label: "Supported Vehicles", href: "#vehicles" },
          { label: "Why RoadAssist", href: "#why-roadassist" },
        ],
      },
      {
        title: "Access",
        links: [
          { label: "Create User Account", href: "/register" },
          { label: "Sign In", href: "/login" },
          { label: "How It Works", href: "#how-it-works" },
        ],
      },
    ],
    legalText: "© 2026 RoadAssist Enterprise Inc. All rights reserved.",
  },
};
