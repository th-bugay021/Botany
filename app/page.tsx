import { GlassNav } from "./components/GlassNav";
import { HeroSection } from "./components/HeroSection";
import { HowItWorksSection } from "./components/HowItWorksSection";
import { SafetyLevelsSection } from "./components/SafetyLevelsSection";
import { SampleResultSection } from "./components/SampleResultSection";
import { HonestByDesignSection } from "./components/HonestByDesignSection";
import { GlobalSection } from "./components/GlobalSection";
import { FinalCtaSection } from "./components/FinalCtaSection";
import { SiteFooter } from "./components/SiteFooter";
import { getMessages } from "./i18n/messages";

export default function HomePage() {
  const messages = getMessages("en");

  return (
    <>
      <GlassNav messages={messages} />
      <main id="main-content">
        <HeroSection messages={messages} />
        <HowItWorksSection messages={messages} />
        <SafetyLevelsSection messages={messages} />
        <SampleResultSection messages={messages} />
        <HonestByDesignSection messages={messages} />
        <GlobalSection messages={messages} />
        <FinalCtaSection messages={messages} />
      </main>
      <SiteFooter messages={messages} />
    </>
  );
}
