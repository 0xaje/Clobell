import { Cta } from '@/components/landing/cta';
import { DevSection } from '@/components/landing/dev-section';
import { EngineFlow } from '@/components/landing/engine-flow';
import { Faq } from '@/components/landing/faq';
import { Hero } from '@/components/landing/hero';
import { Integrations } from '@/components/landing/integrations';
import { OnchainProof } from '@/components/landing/onchain-proof';
import { Problem } from '@/components/landing/problem';
import { Receipts } from '@/components/landing/receipts';
import { ScenarioTeaser } from '@/components/landing/scenario-teaser';
import { States } from '@/components/landing/states';
import { TickerTape } from '@/components/landing/ticker-tape';
import { WeekendStory } from '@/components/landing/weekend-story';

export default function Home() {
  return (
    <>
      <Hero />
      <TickerTape />
      <Problem lastWeekend={<Receipts />} />
      <WeekendStory />
      <States />
      <EngineFlow />
      <ScenarioTeaser />
      <OnchainProof />
      <DevSection />
      <Integrations />
      <Faq />
      <Cta />
    </>
  );
}
