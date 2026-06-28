import { useEffect, useMemo, useRef, useState } from "react";
import StaggeredMenu from "./StaggeredMenu";

const pages = [
  { label: "HOME", ariaLabel: "返回首页", href: "/" },
  { label: "WORKS", ariaLabel: "浏览作品", href: "/works" },
  { label: "CONTACT", ariaLabel: "了解团队与合作方式", href: "/contact" }
];

const workCategories = [
  { value: "animation", label: "产品动画" },
  { value: "selling-point", label: "产品卖点" },
  { value: "still", label: "产品静帧" }
];

function projectWorkCategory(project) {
  if (workCategories.some((category) => category.value === project.workType)) return project.workType;
  if (!project.video) return "still";
  const text = [project.title, project.desc, ...(project.tags || [])].join(" ");
  const sellingPointKeywords = /面料|防水|透气|透湿|凉感|蓄热|抗菌|吸湿|排汗|无氨|三防|蛋白丝|冰盾|通风|防撞|拆解|编织|材质|科技/;
  return sellingPointKeywords.test(text) ? "selling-point" : "animation";
}

function slugify(value) {
  return String(value || "")
    .trim()
    .toLowerCase()
    .replace(/\s+/g, "-")
    .replace(/[^\w\u4e00-\u9fa5-]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .replace(/-+/g, "-");
}

function projectId(project, index) {
  return project.slug || `${slugify(project.title) || "project"}-${index}`;
}

function projectPath(project, projects) {
  return `/project?id=${encodeURIComponent(projectId(project, projects.indexOf(project)))}`;
}

function useIntersectionActivity(rootMargin = "200px") {
  const ref = useRef(null);
  const [active, setActive] = useState(false);

  useEffect(() => {
    const node = ref.current;
    if (!node || !("IntersectionObserver" in window)) {
      setActive(true);
      return undefined;
    }
    const observer = new IntersectionObserver(([entry]) => setActive(entry.isIntersecting), { rootMargin });
    observer.observe(node);
    return () => observer.disconnect();
  }, [rootMargin]);

  return [ref, active];
}

function ProjectThumbnail({ project, loading = "lazy", preserveRatio = false }) {
  const defaultRatio = preserveRatio && project.workType === "selling-point" ? 3 / 4 : null;
  const [ratio, setRatio] = useState(defaultRatio);
  const mediaRef = useRef(null);
  const needsVideoFrame = Boolean(project.video && !(project.workType === "animation" && project.poster));
  const [shouldLoadVideo, setShouldLoadVideo] = useState(false);
  const mediaStyle = preserveRatio && ratio ? { aspectRatio: String(ratio) } : undefined;

  useEffect(() => {
    if (!needsVideoFrame) return undefined;
    const node = mediaRef.current;
    if (!node || !("IntersectionObserver" in window)) {
      setShouldLoadVideo(true);
      return undefined;
    }
    const observer = new IntersectionObserver(([entry]) => {
      if (!entry.isIntersecting) return;
      setShouldLoadVideo(true);
      observer.disconnect();
    }, { rootMargin: "320px 0px" });
    observer.observe(node);
    return () => observer.disconnect();
  }, [needsVideoFrame, project.video]);

  if (project.workType === "animation" && project.poster) {
    return <img src={`/${project.poster}`} alt={project.title} loading={loading} />;
  }

  if (project.video) {
    return (
      <video
        ref={mediaRef}
        src={shouldLoadVideo ? `/${project.video}#t=0.001` : undefined}
        aria-label={project.title}
        muted
        playsInline
        preload={shouldLoadVideo ? "metadata" : "none"}
        style={mediaStyle}
        onLoadedMetadata={(event) => {
          const media = event.currentTarget;
          if (media.videoWidth && media.videoHeight) setRatio(media.videoWidth / media.videoHeight);
        }}
      />
    );
  }
  if (project.poster) return <img src={`/${project.poster}`} alt={project.title} loading={loading} />;
  return null;
}

function AdaptiveProjectMedia({ project, maxHeight = 88 }) {
  const defaultRatio = project.workType === "selling-point" ? 3 / 4 : null;
  const [ratio, setRatio] = useState(defaultRatio);
  const mediaStyle = ratio
    ? { width: `min(100%, ${(maxHeight * ratio).toFixed(3)}vh)`, aspectRatio: String(ratio) }
    : undefined;

  if (project.video) {
    const categoryPoster = project.workType === "animation" && project.poster
      ? `/${project.poster}`
      : undefined;
    return (
      <video
        src={`/${project.video}`}
        controls
        playsInline
        poster={categoryPoster}
        style={mediaStyle}
        onLoadedMetadata={(event) => {
          const media = event.currentTarget;
          if (media.videoWidth && media.videoHeight) setRatio(media.videoWidth / media.videoHeight);
        }}
      />
    );
  }

  return (
    <img
      src={`/${project.poster}`}
      alt={project.title}
      style={mediaStyle}
      onLoad={(event) => {
        const media = event.currentTarget;
        if (media.naturalWidth && media.naturalHeight) setRatio(media.naturalWidth / media.naturalHeight);
      }}
    />
  );
}

function useLocation() {
  const readLocation = () => ({
    pathname: window.location.pathname,
    search: window.location.search
  });
  const [location, setLocation] = useState(readLocation);

  useEffect(() => {
    const update = () => setLocation(readLocation());
    window.addEventListener("popstate", update);
    return () => window.removeEventListener("popstate", update);
  }, []);

  const navigate = (href) => {
    window.history.pushState({}, "", href);
    setLocation(readLocation());
    window.scrollTo({ top: 0, behavior: "instant" });
  };

  return { location, navigate };
}

function AppLink({ href, navigate, children, className, onClick, ...props }) {
  return (
    <a
      href={href}
      className={className}
      {...props}
      onClick={(event) => {
        if (href.startsWith("/")) {
          event.preventDefault();
          navigate(href);
        }
        onClick?.(event);
      }}
    >
      {children}
    </a>
  );
}

function Header({ pathname, navigate }) {
  return (
    <StaggeredMenu
      items={pages}
      pathname={pathname}
      onNavigate={navigate}
      colors={["#4b4b4f", "#9a9a9f"]}
      accentColor="#b8b8bd"
    />
  );
}

function Home({ projects, navigate }) {
  const mediaProjects = projects.filter((project) => project.poster || project.video);
  const heroProjects = mediaProjects.filter((project) => project.workType === "animation" && project.poster).slice(0, 12);
  const [heroRef, heroActive] = useIntersectionActivity("120px");
  const [partnerRef, partnerActive] = useIntersectionActivity("160px");
  const featuredProjects = [
    { sourceTitle: "迪桑特高尔夫T恤", displayTitle: "迪桑特高尔夫 T恤" },
    { sourceTitle: "Fila呼吸壳", displayTitle: "FILA 冲锋衣" },
    { sourceTitle: "gb童车", displayTitle: "gb 童车" },
    { sourceTitle: "OEAK 深v内衣", displayTitle: "OEAK 深 V 内衣" }
  ].map((selection) => ({
    ...selection,
    project: mediaProjects.find((project) => project.title === selection.sourceTitle)
  })).filter((selection) => selection.project);
  const partnerNames = Array.from(new Set(
    projects.map((project) => project.detail?.client).filter((client) => client && client !== "品牌客户")
  ));
  return (
    <main className="home-page">
      <section className={`kinetic-home ${heroActive ? "is-active" : "is-paused"}`} ref={heroRef}>
        <div className="kinetic-cloud" aria-label="作品缩略图预览">
          {heroProjects.map((project, index) => {
            const angle = index * 2.399963 + (index % 5) * 0.16;
            const point = (x, y, modifier = 0) => ({
              "--from-x": `${50 + Math.cos(angle) * x}vw`,
              "--from-y": `${50 + Math.sin(angle) * y}vh`,
              "--mid-x": `${50 + Math.cos(angle * 1.37) * (8 + (index % 5) * 2.4)}vw`,
              "--mid-y": `${50 + Math.sin(angle * 1.37) * (5 + (index % 4) * 2.1)}vh`,
              "--to-x": `${50 + Math.cos(angle + 0.9) * (38 + (index % 6) * 6)}vw`,
              "--to-y": `${50 + Math.sin(angle + 0.9) * (26 + (index % 5) * 4.8)}vh`,
              "--card-w": `${54 + (index % 7) * 10}px`,
              "--delay": `${-index * 0.28 + modifier}s`,
              "--duration": `${10 + (index % 6) * 0.7}s`,
              "--rotate-a": `${(index % 9) * 4 - 16}deg`,
              "--rotate-b": `${((index + 4) % 11) * 4 - 20}deg`
            });
            return (
              <AppLink
                key={projectId(project, index)}
                href={projectPath(project, projects)}
                navigate={navigate}
                className={`float-frame depth-${index % 3}`}
                style={point(58 + (index % 4) * 8, 39 + (index % 3) * 7)}
                aria-label={`查看作品：${project.title}`}
              >
                <ProjectThumbnail project={project} loading="eager" />
              </AppLink>
            );
          })}
        </div>
        <section className="home-copy">
          <h1>Value, made visible.</h1>
          <p>3D motion and imagery for <span>apparel &amp; textiles</span></p>
        </section>
        <a href="#featured-works" className="scroll-cue">EXPLORE OUR WORK</a>
      </section>

      <section className="home-about" aria-labelledby="home-about-title">
        <div className="home-about-title">
          <h2 id="home-about-title">关于光合杂设</h2>
          <AppLink href="/contact" navigate={navigate}>认识我们的团队 <span aria-hidden="true">↗</span></AppLink>
        </div>
        <div className="home-about-copy">
          <p>光合杂设专注于服装、面料与柔性产品的三维视觉表达，为品牌提供从策略梳理到成片交付的一站式数字内容服务。</p>
          <p>我们以真实材质和清晰信息为基础，把难以描述的结构、性能与触感，转化为可理解、可传播、可转化的视觉内容。</p>
          <ul aria-label="核心能力">
            <li>内容策划</li>
            <li>三维建模</li>
            <li>面料材质</li>
            <li>产品动画</li>
            <li>美术静帧</li>
          </ul>
        </div>
      </section>

      <section className="home-featured" id="featured-works" aria-labelledby="featured-title">
        <header className="featured-heading">
          <h2 id="featured-title">代表作品</h2>
          <AppLink href="/works" navigate={navigate}>浏览完整作品集 <span aria-hidden="true">↗</span></AppLink>
        </header>
        <div className="featured-grid">
          {featuredProjects.map(({ project, displayTitle }, index) => (
            <AppLink
              key={projectId(project, index)}
              href={projectPath(project, projects)}
              navigate={navigate}
              className={`featured-card featured-card-${index + 1}`}
            >
              <div className="featured-media"><ProjectThumbnail project={project} /></div>
              <div className="featured-caption">
                <h3>{displayTitle}</h3>
                <span>{workCategories.find((category) => category.value === projectWorkCategory(project))?.label}</span>
              </div>
            </AppLink>
          ))}
        </div>
      </section>

      {partnerNames.length > 0 && (
        <section className={`partner-section ${partnerActive ? "is-active" : "is-paused"}`} aria-labelledby="partner-title" ref={partnerRef}>
          <header className="partner-heading">
            <h2 id="partner-title">合作品牌</h2>
            <p>以稳定的三维制作能力，陪伴品牌持续输出高质量视觉内容</p>
          </header>
          <div className="partner-marquee" aria-label={`合作品牌：${partnerNames.join("、")}`}>
            <div className="partner-track">
              <div className="partner-group">
                {partnerNames.map((name) => <span key={name}>{name}</span>)}
              </div>
              <div className="partner-group" aria-hidden="true">
                {partnerNames.map((name) => <span key={`copy-${name}`}>{name}</span>)}
              </div>
            </div>
          </div>
        </section>
      )}
    </main>
  );
}

function Works({ projects, navigate }) {
  const mediaProjects = projects.filter((project) => project.poster || project.video);
  const [activeCategory, setActiveCategory] = useState("animation");
  const [selectedProject, setSelectedProject] = useState(null);
  const visibleProjects = mediaProjects.filter((project) => projectWorkCategory(project) === activeCategory);

  useEffect(() => {
    if (!selectedProject) return undefined;
    const closeOnEscape = (event) => event.key === "Escape" && setSelectedProject(null);
    document.body.classList.add("detail-is-open");
    window.addEventListener("keydown", closeOnEscape);
    return () => {
      document.body.classList.remove("detail-is-open");
      window.removeEventListener("keydown", closeOnEscape);
    };
  }, [selectedProject]);

  return (
    <>
      <main className="works-page">
        <header className="works-categories" aria-label="作品分类">
          <h1>作品</h1>
          <div className="category-tabs" role="tablist" aria-label="选择作品分类">
            {workCategories.map((category) => {
              const count = mediaProjects.filter((project) => projectWorkCategory(project) === category.value).length;
              return (
                <button
                  key={category.value}
                  type="button"
                  role="tab"
                  aria-selected={activeCategory === category.value}
                  className={activeCategory === category.value ? "active" : ""}
                  onClick={() => setActiveCategory(category.value)}
                >
                  <span>{category.label}</span>
                  <small>{String(count).padStart(2, "0")}</small>
                </button>
              );
            })}
          </div>
        </header>
        <div className="works-feed">
          {visibleProjects.map((project, index) => (
            <article
              className={`work-card work-card-${(index % 7) + 1}`}
              key={projectId(project, index)}
              role="button"
              tabIndex={0}
              aria-label={`打开作品：${project.title}`}
              onClick={() => setSelectedProject(project)}
              onKeyDown={(event) => {
                if (event.key === "Enter" || event.key === " ") {
                  event.preventDefault();
                  setSelectedProject(project);
                }
              }}
            >
              <ProjectThumbnail project={project} loading={index < 6 ? "eager" : "lazy"} preserveRatio />
              <div className="work-overlay">
                <h2>{project.title}</h2>
                <span className="work-detail-label">查看详情</span>
              </div>
            </article>
          ))}
          {!visibleProjects.length && (
            <div className="empty-category">
              <p>更多作品正在整理中</p>
              <span>新的项目案例将在这里持续更新</span>
            </div>
          )}
        </div>
      </main>
      {selectedProject && (
        <WorkDetailOverlay project={selectedProject} onClose={() => setSelectedProject(null)} />
      )}
    </>
  );
}

function WorkDetailOverlay({ project, onClose }) {
  const scrollRef = useRef(null);
  const detail = project.detail || {};
  const sections = Array.isArray(detail.sections) ? detail.sections : [];

  useEffect(() => {
    scrollRef.current?.scrollTo({ top: 0, behavior: "instant" });
  }, [project]);

  return (
    <div className="work-detail-layer" role="dialog" aria-modal="true" aria-labelledby="work-detail-title">
      <button className="work-detail-backdrop" type="button" aria-label="关闭作品详情" onClick={onClose} />
      <article className="work-detail-sheet" ref={scrollRef}>
        <header className="work-detail-toolbar">
          <span>PROJECT DETAIL</span>
          <button type="button" onClick={onClose}>CLOSE <span aria-hidden="true">×</span></button>
        </header>
        <div className="work-detail-content">
          <header className="work-detail-head">
            <h2 id="work-detail-title">{project.title}</h2>
            <p className="work-detail-summary">{detail.desc || project.desc || "查看项目的完整视觉呈现"}</p>
          </header>

          <div className="work-detail-meta">
            {detail.client && <p><span>CLIENT</span><strong>{detail.client}</strong></p>}
            {detail.date && <p><span>DATE</span><strong>{detail.date}</strong></p>}
            {detail.role && <p><span>ROLE</span><strong>{detail.role}</strong></p>}
          </div>

          <div className="work-detail-media">
            <AdaptiveProjectMedia project={project} />
          </div>

          {sections.length > 0 && (
            <div className="work-detail-sections">
              {sections.map((section, index) => {
                if (section.type === "text") {
                  return <section className="detail-text-block" key={index}><h3>{section.heading}</h3><p>{section.body}</p></section>;
                }
                if (section.type === "grid") {
                  return <div className="detail-image-grid" key={index}>{(section.items || []).map((item, itemIndex) => <figure key={itemIndex}><img src={`/${item.src}`} alt={item.alt || ""} /><figcaption>{item.caption}</figcaption></figure>)}</div>;
                }
                return <figure className="detail-image-block" key={index}><img src={`/${section.src}`} alt={section.alt || ""} /><figcaption>{section.caption}</figcaption></figure>;
              })}
            </div>
          )}
        </div>
      </article>
    </div>
  );
}

function Project({ projects, search, navigate }) {
  const id = new URLSearchParams(search).get("id");
  const project = projects.find((item, index) => projectId(item, index) === id) || projects[0];
  if (!project) return null;
  const detail = project.detail || {};
  return (
    <main className="project-page">
      <AppLink href="/works" navigate={navigate} className="back-link">返回作品列表</AppLink>
      <header className="project-head">
        <h1>{project.title}</h1>
        <p className="project-description">{detail.desc || project.desc || "查看项目的完整视觉呈现。"}</p>
      </header>
      <div className="project-media">
        <AdaptiveProjectMedia project={project} maxHeight={82} />
      </div>
    </main>
  );
}

function Contact() {
  return (
    <main className="contact-page">
      <header className="contact-hero">
        <h1>把产品价值<br />做成看得见的内容</h1>
        <div className="contact-intro">
          <p>我们专注商业三维视觉与技术美术，以策略、创意和制作协同，为品牌完成从产品理解到内容交付的完整链路。</p>
        </div>
      </header>

      <section className="business-section" aria-labelledby="business-title">
        <div className="business-heading">
          <h2 id="business-title">我们提供的服务</h2>
          <p>围绕服装、面料与柔性产品，我们用三维技术准确呈现产品形态、材质细节与功能卖点，为品牌建立可持续使用的数字视觉资产。</p>
        </div>
        <div className="business-list">
          <article>
            <h3>产品动画与传播内容</h3>
            <p>面向新品发布、商品详情、主图视频及社交媒体传播，制作兼顾产品信息、视觉质感与传播节奏的三维动态内容。</p>
          </article>
          <article>
            <h3>数字资产与材质开发</h3>
            <p>提供服装数字化建模、面料程序化材质与纹理开发，为动画、静帧及后续数字资产应用建立准确、统一、可复用的制作基础。</p>
          </article>
        </div>
      </section>

      <section className="team-section lead-section" aria-label="陈伟光介绍">
        <article className="profile-card profile-card-lead">
          <div className="profile-name">
            <h3>陈伟光</h3>
          </div>
          <div className="profile-copy">
            <p>拥有6年电商设计、4年三维设计及2年以上服装行业经验，毕业于南京艺术学院视觉传达专业。</p>
            <p>从品牌策略与商业目标出发理解项目，熟悉电商内容生产、产品表达与转化场景中的实际需求。</p>
            <p>负责商业项目对接、视觉策划与项目落地，并参与服装建模、面料渲染和美术静帧等核心制作环节。</p>
            <ul className="profile-tags" aria-label="专业方向">
              <li>商业项目对接</li>
              <li>视觉策划</li>
              <li>服装建模</li>
              <li>面料渲染</li>
              <li>美术静帧</li>
            </ul>
          </div>
        </article>
      </section>

      <section className="team-section" aria-label="团队成员介绍">
        <div className="member-grid">
          <article className="profile-card">
            <div className="profile-name">
              <h3>潘凡登</h3>
            </div>
            <div className="profile-copy">
              <p>专注三维视觉创作与技术美术，工作覆盖建模、渲染、场景设计、动画制作及程序化纹理开发。</p>
              <p>以 ZBrush 完成结构与细节塑造，熟悉 Substance Designer 等工具，擅长文具、书包等产品的材质建立与真实感渲染。</p>
              <p>能够准确区分并还原织物纤维、皮革褶皱、金属抛光与塑料哑光等表面特征，让产品质感在画面中清晰可辨。</p>
              <ul className="profile-tags" aria-label="专业方向">
                <li>ZBrush 建模</li>
                <li>材质渲染</li>
                <li>场景与动画</li>
                <li>程序化纹理</li>
              </ul>
            </div>
          </article>

          <article className="profile-card">
            <div className="profile-name">
              <h3>林洁</h3>
            </div>
            <div className="profile-copy">
              <p>专注母婴、玩具与服装领域的数字艺术设计，主要负责 Houdini 特效与 C4D 动画制作。</p>
              <p>擅长将三维、动力学特效与实景合成结合，用动态语言呈现产品结构、使用体验与视觉记忆点。</p>
              <div className="skills-list">
                <p><strong>Houdini</strong><span>流体 / 布料动力学模拟 / 粒子系统构建</span></p>
                <p><strong>C4D</strong><span>产品动画 / 角色 / 实景合成 / 玩具类 IP 三维可视化</span></p>
              </div>
              <ul className="profile-tags" aria-label="专业方向">
                <li>Houdini 特效</li>
                <li>C4D 动画</li>
                <li>实景合成</li>
                <li>IP 三维可视化</li>
              </ul>
            </div>
          </article>
        </div>
      </section>

      <footer className="contact-footer">
        <a className="contact-line" href="tel:13605607552"><span>手机</span><strong>13605607552</strong></a>
        <p className="contact-line"><span>微信</span><strong>GuangheZashe</strong></p>
        <a className="contact-line" href="mailto:1533626191@qq.com"><span>邮箱</span><strong>1533626191@qq.com</strong></a>
      </footer>
    </main>
  );
}

export default function App() {
  const projects = useMemo(() => Array.isArray(window.allProjects) ? window.allProjects : [], []);
  const { location, navigate } = useLocation();
  const pathname = location.pathname === "/index.html" ? "/" : location.pathname;
  let page = <Home projects={projects} navigate={navigate} />;
  if (pathname === "/works") page = <Works projects={projects} navigate={navigate} />;
  if (pathname === "/contact") page = <Contact />;
  if (pathname === "/project") page = <Project projects={projects} search={location.search} navigate={navigate} />;

  return <><Header pathname={pathname} navigate={navigate} />{page}</>;
}
