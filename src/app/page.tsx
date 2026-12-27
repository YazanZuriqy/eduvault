import Link from "next/link";
import { IconBook, IconCheckCircle, IconShield } from "@/components/Icons";

const portraitSrc = `${process.env.NEXT_PUBLIC_BASE_PATH ?? "/eduvault"}/teacher-portrait.png`;

const pillars = [
  {
    icon: IconBook,
    title: "جلساتك مرتبة حسب المسار والتاريخ",
    detail: "كل حصة مسجلة مصنّفة بالوحدة والدرس والتاريخ، لتصل إلى محاضرتك فورًا دون بحث عشوائي.",
  },
  {
    icon: IconCheckCircle,
    title: "اختبارات تفاعلية وتقييم واضح",
    detail: "اختبارات يومية وشاملة بمعادلات رياضية ورسوم بيانية دقيقة ومؤشرات إنجاز لحظية.",
  },
  {
    icon: IconShield,
    title: "خصوصية محكمة لمحتواك التعليمي",
    detail: "حسابات مخصصة ومرتبطة بأجهزة الطلبة مع حماية للعرض ومتابعة سهلة لولي الأمر.",
  },
];

const Home = () => (
  <main className="landing-page">
    <div className="landing-inner">
      <nav aria-label="التنقل الرئيسي" className="landing-nav">
        <Link href="/" className="landing-brand">
          <img src={portraitSrc} alt="الأستاذ يزن الزريقي" className="teacher-portrait" />
          <bdi dir="ltr">
            EduVault<span className="landing-brand-dot">.</span>
          </bdi>
        </Link>
        <div className="landing-nav-actions">
          <Link href="/parent" className="landing-nav-link">
            بوابة ولي الأمر
          </Link>
          <Link href="/auth" className="primary-button">
            دخول المنصة
          </Link>
        </div>
      </nav>

      <section aria-labelledby="site-title" className="landing-hero">
        <div>
          <h1 id="site-title" className="landing-headline">
            تعليمٌ شخصي{" "}
            <span className="landing-headline-accent">بمساحةٍ منظّمة وآمنة.</span>
          </h1>
          <p className="landing-lead">
            منصة تعليمية خاصة تجمع حصصك المسجلة حسب المسار والتاريخ، والاختبارات التفاعلية، ومتابعة
            الإنجاز في تجربة واحدة هادئة وواضحة.
          </p>
          <div className="landing-cta-row">
            <Link href="/auth" className="primary-button">
              ابدأ الدخول إلى حسابك
            </Link>
            <Link href="/checkout" className="studio-topbar-btn">
              الاطلاع على الباقات
            </Link>
          </div>
          <div className="landing-teacher-sig" aria-label="منشئ المنصة">
            <span className="landing-teacher-name">أ. يزن الزريقي</span>
            <span className="landing-teacher-latin" dir="ltr">
              T. Yazan Zuriqy
            </span>
          </div>
        </div>

        <div className="landing-portrait-frame" aria-hidden="true">
          <img src={portraitSrc} alt="" className="landing-portrait-img" />
        </div>
      </section>

      <section aria-label="مزايا المنصة" className="landing-pillars">
        {pillars.map((pillar) => {
          const Icon = pillar.icon;
          return (
            <article key={pillar.title} className="landing-pillar">
              <span className="landing-pillar-icon">
                <Icon size={20} />
              </span>
              <h2>{pillar.title}</h2>
              <p>{pillar.detail}</p>
            </article>
          );
        })}
      </section>
    </div>
  </main>
);

export default Home;
