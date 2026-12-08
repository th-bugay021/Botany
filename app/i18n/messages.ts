export const BRAND_NAME = "Botany" as const;

export type Locale = "en";

export interface SiteMessages {
  meta: {
    title: string;
    description: string;
  };
  a11y: {
    skipToContent: string;
    primaryNav: string;
    heroRegion: string;
    heroScenePlaceholder: string;
    toggleThemeToDark: string;
    toggleThemeToLight: string;
    themeButtonLabel: string;
    mobileNavSheet: string;
  };
  nav: {
    wordmark: string;
    howItWorks: string;
    safetyLevels: string;
    sampleResult: string;
    global: string;
    identifyCta: string;
    searchLink: string;
    openMenu: string;
    closeMenu: string;
  };
  hero: {
    headline: string;
    subhead: string;
    primaryCta: string;
    secondaryCta: string;
    scrollHint: string;
    reducedMotionNote: string;
    placeholderBadge: string;
    stages: readonly {
      id: string;
      caption: string;
    }[];
  };
  howItWorks: {
    heading: string;
    intro: string;
    steps: readonly {
      number: string;
      title: string;
      description: string;
      placeholderLabel: string;
    }[];
  };
  safetyLevels: {
    heading: string;
    intro: string;
    sampleBadge: string;
    bannerGroupLabel: string;
    signalAnatomy: {
      heading: string;
      iconLabel: string;
      textLabel: string;
      edgeLabel: string;
    };
    banners: {
      toxic: {
        label: string;
        detail: string;
        audiences: readonly string[];
        meaning: string;
      };
      caution: {
        label: string;
        detail: string;
        audiences: readonly string[];
        meaning: string;
      };
      low: {
        label: string;
        detail: string;
        meaning: string;
      };
      unknown: {
        label: string;
        detail: string;
        meaning: string;
      };
    };
    callouts: {
      notColorAlone: {
        title: string;
        body: string;
      };
      unknownNeutral: {
        title: string;
        body: string;
      };
    };
  };
  sampleResult: {
    heading: string;
    intro: string;
    cardRegionLabel: string;
    calloutsHeading: string;
    badges: {
      sample: string;
      unverified: string;
    };
    banner: {
      label: string;
      detail: string;
      audiences: readonly string[];
    };
    identity: {
      commonName: string;
      botanicalName: string;
      confidenceLevel: string;
      confidenceExplanation: string;
    };
    emergency: {
      heading: string;
      contactLabel: string;
      phonePlaceholder: string;
      note: string;
    };
    lookalike: {
      heading: string;
      name: string;
      howToTellApartLabel: string;
      difference: string;
    };
    effects: {
      heading: string;
      items: readonly string[];
    };
    sources: {
      buttonLabel: string;
      summaryCount: string;
      attributionNote: string;
      entryTitle: string;
      entryDetail: string;
    };
    disclaimer: {
      heading: string;
      text: string;
    };
    callouts: readonly {
      id: string;
      title: string;
      body: string;
    }[];
  };
  honestByDesign: {
    heading: string;
    intro: string;
    blocks: readonly {
      id: "confidence" | "lookalikes" | "sources";
      title: string;
      body: string;
      iconLabel: string;
    }[];
    chipsHeading: string;
    chips: readonly {
      level: "high" | "medium" | "low";
      label: string;
      behavior: string;
    }[];
    closingNote: string;
  };
  global: {
    heading: string;
    intro: string;
    blocks: readonly {
      id: "language" | "aliases" | "emergency";
      title: string;
      status: string;
      body: string;
      iconLabel: string;
    }[];
    languagesHeading: string;
    languages: readonly {
      id: string;
      label: string;
      status: "available" | "comingSoon";
      statusText: string;
    }[];
    closingNote: string;
  };
  finalCta: {
    heading: string;
    support: string;
    primaryCta: string;
    secondaryCta: string;
  };
  footer: {
    wordmark: string;
    startingPointLine: string;
    disclaimerHeading: string;
    disclaimerText: string;
    productHeading: string;
    legalHeading: string;
    links: {
      howItWorks: string;
      safetyLevels: string;
      sampleResult: string;
      honestByDesign: string;
      global: string;
    };
    legalPlaceholders: readonly {
      id: string;
      label: string;
      status: string;
      ariaLabel: string;
    }[];
    backToTop: string;
    copyrightTemplate: string;
  };
}

const enMessages: SiteMessages = {
  meta: {
    title: `${BRAND_NAME} — Know the plant before you touch it`,
    description:
      "Photograph a plant to see possible matches, effects on the body, and clear toxicity warnings with honest confidence.",
  },
  a11y: {
    skipToContent: "Skip to main content",
    primaryNav: "Primary navigation",
    heroRegion: "Plant identification overview",
    heroScenePlaceholder:
      "Placeholder botanical specimen illustration representing scroll-driven plant inspection frames",
    toggleThemeToDark: "Switch to dark theme",
    toggleThemeToLight: "Switch to light theme",
    themeButtonLabel: "Theme",
    mobileNavSheet: "Navigation menu",
  },
  nav: {
    wordmark: BRAND_NAME,
    howItWorks: "How it works",
    safetyLevels: "Safety levels",
    sampleResult: "Sample result",
    global: "Global",
    identifyCta: "Identify a plant",
    searchLink: "Search by name",
    openMenu: "Open navigation menu",
    closeMenu: "Close navigation menu",
  },
  hero: {
    headline: "Know what a plant can do before anyone touches it",
    subhead:
      "Take a photo to see possible species matches, effects on the body, and toxicity warnings first, with honest confidence and cited sources.",
    primaryCta: "Identify a plant",
    secondaryCta: "Search by name",
    scrollHint: "Scroll to inspect the specimen",
    reducedMotionNote: "Static view shown because reduced motion is enabled.",
    placeholderBadge: "Placeholder hero scene (awaiting frame sequence)",
    stages: [
      {
        id: "capture",
        caption: "Frame the leaf, stem, or flower in clear light.",
      },
      {
        id: "compare",
        caption: "Compare visible traits and dangerous lookalikes.",
      },
      {
        id: "safety",
        caption: "Read toxicity and emergency context before anything else.",
      },
    ],
  },
  howItWorks: {
    heading: "How it works",
    intro: "Go from a plant photo to clear safety context in three steps.",
    steps: [
      {
        number: "1",
        title: "Take 1 to 3 photos",
        description: "Capture the whole plant, a leaf, a flower, or a fruit in clear light.",
        placeholderLabel: "Placeholder diagram: photo framing guide",
      },
      {
        number: "2",
        title: "See the best matches",
        description: "Review top possible matches with honest confidence levels, plus lookalikes.",
        placeholderLabel: "Placeholder diagram: match and lookalike comparison",
      },
      {
        number: "3",
        title: "Read the safety information first",
        description: "Toxicity and emergency context come before anything else.",
        placeholderLabel: "Placeholder diagram: safety notice priority",
      },
    ],
  },
  safetyLevels: {
    heading: "Safety first",
    intro: "Toxicity comes before plant identity, and Unknown never looks safe.",
    sampleBadge: "Sample",
    bannerGroupLabel: "Sample severity levels",
    signalAnatomy: {
      heading: "Three signals on every banner:",
      iconLabel: "Icon: octagon shape",
      textLabel: "Label: Toxic",
      edgeLabel: "Edge: solid border with inner ring",
    },
    banners: {
      toxic: {
        label: "Toxic",
        detail: "Do not touch or eat. Keep children and pets away.",
        audiences: ["People", "Dogs", "Cats"],
        meaning: "Sample: reviewed records report harmful effects for listed audiences.",
      },
      caution: {
        label: "Use caution",
        detail: "Can cause harm in some situations. Keep children and pets away.",
        audiences: ["People", "Pets"],
        meaning: "Sample: reactions can depend on part, preparation, or amount.",
      },
      low: {
        label: "Generally low risk",
        detail: "Do not eat or use it based on this result.",
        meaning: "Sample: reviewed records show low risk, never a guarantee to eat or use.",
      },
      unknown: {
        label: "Unknown risk",
        detail: "No reliable safety data. Treat as potentially harmful.",
        meaning: "Sample: shown when safety records are missing or confidence is too low.",
      },
    },
    callouts: {
      notColorAlone: {
        title: "Never color alone",
        body: "Each level pairs a distinct icon shape, plain-language label, and border style so color-blind readers and grayscale screenshots stay clear.",
      },
      unknownNeutral: {
        title: "Unknown never looks like low risk",
        body: "When records are missing or a match is uncertain, the banner stays neutral slate with a dashed edge rather than using green or a checkmark.",
      },
    },
  },
  sampleResult: {
    heading: "Sample result",
    intro: "See how a plant match card puts toxicity warnings and emergency details before plant identity.",
    cardRegionLabel: "Sample plant identification result preview",
    calloutsHeading: "Why the card reads in this order",
    badges: {
      sample: "Sample",
      unverified: "UNVERIFIED",
    },
    banner: {
      label: "Use caution",
      detail: "Can cause harm in some situations. Keep children and pets away.",
      audiences: ["People", "Dogs", "Cats"],
    },
    identity: {
      commonName: "Meadowleaf Sample",
      botanicalName: "Exemplum fictum",
      confidenceLevel: "Medium confidence",
      confidenceExplanation:
        "Visible leaf notches match this placeholder sample, though the stem and flower are hidden in the photo.",
    },
    emergency: {
      heading: "Emergency contact (Sample)",
      contactLabel: "Poison helpline placeholder (UNVERIFIED):",
      phonePlaceholder: "000-555-0199",
      note: "Fictional sample number. Real results load a country-specific hotline from verified records.",
    },
    lookalike: {
      heading: "Lookalike warning (Sample, UNVERIFIED)",
      name: "False Velvetweed (Sample placeholder)",
      howToTellApartLabel: "How to tell them apart:",
      difference:
        "Placeholder sample leaves grow in opposite pairs with smooth edges rather than single toothed stalks.",
    },
    effects: {
      heading: "Effects on the body (Sample, UNVERIFIED)",
      items: [
        "Sample effect: skin itching or redness after contact with fresh sap.",
        "Sample effect: stomach upset if any part is chewed or swallowed.",
        "Sample effect: eye irritation if sap is transferred before washing hands.",
      ],
    },
    sources: {
      buttonLabel: "Sources",
      summaryCount: "Sample record (UNVERIFIED)",
      attributionNote:
        "Every fact shown above (identity traits, lookalike warning, and body effects) sits under these cited records.",
      entryTitle: "Fictional Herbarium Entry 04 (Sample, UNVERIFIED)",
      entryDetail:
        "Placeholder botanical and toxicology record used only to preview citation layout. Not a real plant or medical source.",
    },
    disclaimer: {
      heading: "Standing disclaimer",
      text: "Do not eat or use any plant based on this result. Confirm with a botanist, doctor or poison control service.",
    },
    callouts: [
      {
        id: "toxicity-first",
        title: "Toxicity first",
        body: "The warning banner and emergency contact sit above the plant name so critical risk is never scrolled past.",
      },
      {
        id: "honest-confidence",
        title: "Honest confidence",
        body: "Word levels explain what the photo supports without false numeric precision.",
      },
      {
        id: "sources-for-every-fact",
        title: "Sources for every fact",
        body: "Every trait, lookalike note, and body effect ties back to cited records in Sources.",
      },
    ],
  },
  honestByDesign: {
    heading: "Honest by design",
    intro: "Results report uncertainty clearly and ask for more evidence rather than guessing.",
    blocks: [
      {
        id: "confidence",
        title: "Honest confidence",
        body: "Confidence appears in words (High, Medium, or Low). When the match is not sure enough, the app does not name an answer and asks for another photo instead.",
        iconLabel: "Placeholder icon: three-level confidence meter",
      },
      {
        id: "lookalikes",
        title: "Lookalike warnings",
        body: "When a harmful plant resembles another species, the result flags the lookalike and explains visible traits to tell them apart.",
        iconLabel: "Placeholder icon: two overlapping leaf outlines",
      },
      {
        id: "sources",
        title: "Sources for every fact",
        body: "Every plant fact in a result links to a cited source record. If data is missing, the field displays \"Not available\" instead of guessing.",
        iconLabel: "Placeholder icon: open record book",
      },
    ],
    chipsHeading: "What each confidence level does",
    chips: [
      {
        level: "high",
        label: "High",
        behavior: "Lists top possible matches with toxicity warnings and sources first.",
      },
      {
        level: "medium",
        label: "Medium",
        behavior: "Pairs possible matches with lookalikes and traits to verify in person.",
      },
      {
        level: "low",
        label: "Low",
        behavior: "Does not name a plant. Asks for a clearer photo from a closer angle.",
      },
    ],
    closingNote:
      "The app can be wrong. Results are a starting point, never permission to eat or use any plant.",
  },
  global: {
    heading: "Global",
    intro:
      "Built on a translation layer so UI copy, regional plant names, and emergency contacts can expand clearly over time.",
    blocks: [
      {
        id: "language",
        title: "Your language",
        status: "English available · More coming soon",
        body: "All visible interface strings flow through one translation layer. English is available now; additional languages are Coming soon.",
        iconLabel: "Placeholder icon: speech globe",
      },
      {
        id: "aliases",
        title: "Local plant names",
        status: "Coming soon",
        body: "Results are designed to pair scientific names with common regional names used locally. Local alias lookup is Coming soon.",
        iconLabel: "Placeholder icon: regional plant label",
      },
      {
        id: "emergency",
        title: "Local emergency contacts",
        status: "Coming soon",
        body: "Results are designed to link to a verified poison or emergency service matched to the reader's country. Verified country contacts are Coming soon.",
        iconLabel: "Placeholder icon: regional emergency shield",
      },
    ],
    languagesHeading: "Supported interface languages",
    languages: [
      {
        id: "en",
        label: "English",
        status: "available",
        statusText: "Available",
      },
      {
        id: "slot-a",
        label: "Language slot A (PLACEHOLDER)",
        status: "comingSoon",
        statusText: "Coming soon",
      },
      {
        id: "slot-b",
        label: "Language slot B (PLACEHOLDER)",
        status: "comingSoon",
        statusText: "Coming soon",
      },
      {
        id: "slot-c",
        label: "Language slot C (PLACEHOLDER)",
        status: "comingSoon",
        statusText: "Coming soon",
      },
    ],
    closingNote:
      "Coverage varies by region, and results should always be confirmed with a local botanist, doctor, or poison control service.",
  },
  finalCta: {
    heading: "Start with safety context",
    support:
      "Review how toxicity warnings, honest confidence, and cited sources shape every match preview.",
    primaryCta: "Identify a plant",
    secondaryCta: "Search by name",
  },
  footer: {
    wordmark: BRAND_NAME,
    startingPointLine: "Results are a starting point, and the app can be wrong.",
    disclaimerHeading: "Standing disclaimer",
    disclaimerText:
      "Do not eat or use any plant based on this result. Confirm with a botanist, doctor or poison control service.",
    productHeading: "Product",
    legalHeading: "Legal",
    links: {
      howItWorks: "How it works",
      safetyLevels: "Safety levels",
      sampleResult: "Sample result",
      honestByDesign: "Honest by design",
      global: "Global",
    },
    legalPlaceholders: [
      {
        id: "privacy",
        label: "Privacy",
        status: "Coming soon",
        ariaLabel: "Privacy policy: Coming soon (placeholder, not yet available)",
      },
      {
        id: "terms",
        label: "Terms",
        status: "Coming soon",
        ariaLabel: "Terms of use: Coming soon (placeholder, not yet available)",
      },
    ],
    backToTop: "Back to top",
    copyrightTemplate: "© {year} {brand}.",
  },
};

const MESSAGES: Record<Locale, SiteMessages> = {
  en: enMessages,
};

export function getMessages(locale: Locale = "en"): SiteMessages {
  return MESSAGES[locale];
}
