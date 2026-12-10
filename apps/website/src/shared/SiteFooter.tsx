import Brand from "./Brand";
import { downloadProps } from "./download";
import { navMenus } from "./siteNav";

/**
 * The footer shared by every page. `sectionBase` is "" on the homepage, where
 * the section links are in-page anchors, and "/" everywhere else.
 */
export default function SiteFooter({
  sectionBase = "/",
  onContact,
  onBackToTop,
}: {
  sectionBase?: "" | "/";
  onContact: () => void;
  onBackToTop?: () => void;
}) {
  const section = (id: string) => `${sectionBase}#${id}`;
  return (
    <footer>
      <div className="footer-top" data-reveal>
        <div className="footer-brand">
          <a href={sectionBase || "#"} aria-label="Kaamivo home">
            <Brand />
          </a>
          <p>
            Intelligent systems.
            <br />
            Very human ambition.
          </p>
          <span className="footer-status">
            <span className="status-dot" /> Available now for Windows
          </span>
        </div>
        <div>
          <h3>Product</h3>
          <a href={section("agents")}>Agents</a>
          <a href={section("process")}>How it works</a>
          <a href={section("features")}>Features</a>
          <a href={section("faq")}>FAQ</a>
        </div>
        <div>
          <h3>Resources</h3>
          {navMenus.map((menu) => (
            <a key={menu.href} href={menu.href}>
              {menu.label}
            </a>
          ))}
        </div>
        <div>
          <h3>Get started</h3>
          <a {...downloadProps}>Download for Windows</a>
          <a href={section("agents")}>Watch the live demo</a>
          <button type="button" onClick={onContact}>
            Contact sales
          </button>
          <a
            href="#top"
            onClick={(e) => {
              e.preventDefault();
              if (onBackToTop) onBackToTop();
              else window.scrollTo({ top: 0, behavior: "smooth" });
            }}
          >
            Back to top ↑
          </a>
        </div>
      </div>
      <div className="footer-bottom">
        <span>
          © {new Date().getFullYear()} Kaamivo. Built for what’s next.
        </span>
        <span>Strategy · Agents · Automation</span>
      </div>
      <div className="footer-wordmark" aria-hidden="true" data-reveal>
        Kaamivo
      </div>
    </footer>
  );
}
