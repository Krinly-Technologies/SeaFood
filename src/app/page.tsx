import SmoothScroll from "@/components/SmoothScroll";
import Nav from "@/components/Nav";
import Footer from "@/components/Footer";
import HeroCatchScene from "@/components/HeroCatchScene";
import MobileOrderBar from "@/components/MobileOrderBar";
import ExploreCatch from "@/components/sections/ExploreCatch";
import FeaturedCollection from "@/components/sections/FeaturedCollection";
import FounderStory from "@/components/sections/FounderStory";
import FreshCatchShowcase from "@/components/sections/FreshCatchShowcase";
import StallToTable from "@/components/sections/StallToTable";
import WhyAnnai from "@/components/sections/WhyAnnai";
import FinalCTA from "@/components/sections/FinalCTA";
import { listCollectionWithProducts } from "@/lib/services/merchandising";
import { listStorefrontCategories } from "@/lib/services/storefront";

export default async function Home() {
  const [categories, bestsellers] = await Promise.all([
    listStorefrontCategories(),
    listCollectionWithProducts("bestsellers", 8),
  ]);

  return (
    <SmoothScroll>
      <Nav />
      <main className="bg-ivory">
        <HeroCatchScene />
        <ExploreCatch categories={categories} />
        <FounderStory />
        <FreshCatchShowcase />
        {bestsellers && (
          <FeaturedCollection
            title={bestsellers.title_en}
            subtitle={bestsellers.subtitle}
            products={bestsellers.products}
          />
        )}
        <StallToTable />
        <WhyAnnai />
        <FinalCTA />
      </main>
      <Footer />
      <MobileOrderBar />
    </SmoothScroll>
  );
}
