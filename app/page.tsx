import { Header } from "./components/site-shell";
import SimpleHero from "./components/simple-hero";
import HomePopups from "./components/home-popups";
import StoreJsonLd from "./components/json-ld";

/** 메인은 한 화면짜리 커버: 푸터 없이, 히어로가 화면 크기에 꼭 맞고 헤더는 그 위에 얹힙니다. */
export default function Home() {
  return (
    <>
      <Header />
      <main className="home-cover">
        <StoreJsonLd />
        <SimpleHero />
        <HomePopups />
      </main>
    </>
  );
}
