import { CarFront, MoveUpRight, Sparkles, Wind } from "lucide-react";

const comforts = [
  { icon: Sparkles, title: "600평대의 넓은 공간", text: "뛰어놀수록 더 커지는 아이의 상상력" },
  { icon: CarFront, title: "편리한 지하주차장", text: "주차부터 입장까지, 여유롭게" },
  { icon: MoveUpRight, title: "편안한 엘리베이터 동선", text: "유모차와 함께 방문해도 편하게" },
  { icon: Wind, title: "쾌적한 환기 · 공조 시스템", text: "신나게 뛰어도 쾌적한 실내 환경" },
];

/** 즐거움은 크게, 걱정은 작게. — 편의시설 소개 띠 섹션 */
export default function ComfortSection() {
  return (
    <section className="comfort-section">
      <div className="container comfort-inner">
        <div>
          <span className="eyebrow">HAPPY KIDS, HAPPY PARENTS</span>
          <h2>
            즐거움은 크게,
            <br />
            걱정은 작게.
          </h2>
          <p>
            아이가 마음껏 노는 동안,
            <br />
            부모님의 마음도 편안할 수 있도록.
          </p>
        </div>
        <div className="comfort-grid">
          {comforts.map((item) => (
            <div className="comfort-item" key={item.title}>
              <span>
                <item.icon size={25} />
              </span>
              <h3>{item.title}</h3>
              <p>{item.text}</p>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}
