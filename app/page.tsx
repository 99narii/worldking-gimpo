import { Header, Footer } from "./components/site-shell";
import SimpleHero from "./components/simple-hero";
import HomePopups from "./components/home-popups";
import HomeIntro from "./components/home-intro";
import StoreJsonLd from "./components/json-ld";

export default function Home() {
  return (
    <>
      <Header />
      <main>
        <StoreJsonLd />
        <SimpleHero />
        <HomeIntro />
        <HomePopups />
      </main>
      <Footer />
    </>
  );
}
