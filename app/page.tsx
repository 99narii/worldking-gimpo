import { Header, Footer } from "./components/site-shell";
import SimpleHero from "./components/simple-hero";
import HomePopups from "./components/home-popups";

export default function Home() {
  return (
    <>
      <Header />
      <main>
        <SimpleHero />
        <HomePopups />
      </main>
      <Footer />
    </>
  );
}
