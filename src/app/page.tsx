import SmoothScroll from "@/components/SmoothScroll";
import Nav from "@/components/Nav";
import Footer from "@/components/Footer";
import HeroCatchScene from "@/components/HeroCatchScene";
import ExploreCatch from "@/components/sections/ExploreCatch";
import FounderStory from "@/components/sections/FounderStory";
import FreshCatchShowcase from "@/components/sections/FreshCatchShowcase";
import StallToTable from "@/components/sections/StallToTable";
import WhyAnnai from "@/components/sections/WhyAnnai";
import FinalCTA from "@/components/sections/FinalCTA";

export default function Home() {
  return (
    <SmoothScroll>
      <Nav />
      <main className="bg-ivory">
        <HeroCatchScene />
        <ExploreCatch />
        <FounderStory />
        <FreshCatchShowcase />
        <StallToTable />
        <WhyAnnai />
        <FinalCTA />
      </main>
      <Footer />
    </SmoothScroll>
  );
}
