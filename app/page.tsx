import Link from 'next/link';
import {
  ArrowRight,
  ArrowUpRight,
  Check,
  Eye,
  Image as ImageIcon,
  ShieldCheck,
  Sparkles,
} from 'lucide-react';

export default function Home() {
  return (
    <main className="home-page">
      <header className="site-header">
        <Link href="/" className="brand" aria-label="VIP, página inicial">
          <span className="brand-mark">V</span>
          <span className="brand-name">VIP<span>.</span></span>
        </Link>
        <nav className="header-nav" aria-label="Navegação principal">
          <a href="#como-funciona">Como funciona</a>
          <Link href="/upload" className="header-cta">
            Acessar imagens <ArrowUpRight size={16} aria-hidden="true" />
          </Link>
        </nav>
      </header>

      <section className="hero-section">
        <div className="hero-copy">
          <div className="eyebrow"><span /> IMAGENS, COM MAIS CONTROLE</div>
          <h1>Compartilhe imagens.<br /><em>Preserve o cuidado.</em></h1>
          <p className="hero-description">
            Envie sua imagem, gere um link e ofereça uma visualização mais cuidadosa — com desfoque interativo e marca d’água.
          </p>
          <div className="hero-actions">
            <Link href="/upload" className="button-primary">
              Enviar uma imagem <ArrowRight size={18} aria-hidden="true" />
            </Link>
            <a href="#como-funciona" className="text-link">Conheça o VIP <ArrowUpRight size={15} aria-hidden="true" /></a>
          </div>
          <div className="hero-note">
            <ShieldCheck size={17} aria-hidden="true" />
            <span>Uma forma simples de compartilhar com mais intenção.</span>
          </div>
        </div>

        <div className="hero-visual" aria-label="Prévia de uma imagem compartilhada com proteção visual">
          <div className="visual-glow" />
          <div className="preview-card">
            <div className="preview-toolbar">
              <div className="preview-brand"><span className="mini-mark">V</span> VIP</div>
              <span className="preview-status"><span /> LINK ATIVO</span>
            </div>
            <div className="preview-art">
              <div className="art-sun" />
              <div className="art-hill art-hill-back" />
              <div className="art-hill art-hill-front" />
              <div className="art-watermark">VIP · VISUALIZAÇÃO PROTEGIDA</div>
              <div className="reveal-prompt"><Eye size={15} aria-hidden="true" /> Pressione para revelar</div>
            </div>
            <div className="preview-caption">
              <div><span className="caption-label">PRÉVIA COMPARTILHADA</span><strong>Uma imagem. Um link.</strong></div>
              <span className="caption-icon"><ArrowUpRight size={17} aria-hidden="true" /></span>
            </div>
          </div>
          <div className="floating-note">
            <span className="floating-icon"><ShieldCheck size={17} aria-hidden="true" /></span>
            <span><strong>Mais cuidado ao compartilhar</strong><small>Desfoque e marca d’água</small></span>
            <Check size={16} className="floating-check" aria-hidden="true" />
          </div>
          <div className="visual-index">01 <span /> 03</div>
        </div>
      </section>

      <section className="feature-section" id="como-funciona">
        <div className="section-heading">
          <div>
            <div className="eyebrow"><span /> FEITO PARA SER SIMPLES</div>
            <h2>Compartilhar pode ser<br /><em>mais consciente.</em></h2>
          </div>
          <p>O VIP reúne o essencial para enviar uma imagem e compartilhá-la com mais contexto e cuidado.</p>
        </div>
        <div className="feature-grid">
          <article className="feature-card">
            <span className="feature-icon"><ImageIcon size={20} aria-hidden="true" /></span>
            <span className="feature-number">01</span>
            <h3>Envie em poucos passos</h3>
            <p>Faça o upload da imagem e encontre seus arquivos em uma galeria clara e organizada.</p>
          </article>
          <article className="feature-card">
            <span className="feature-icon"><Eye size={20} aria-hidden="true" /></span>
            <span className="feature-number">02</span>
            <h3>Revele no momento certo</h3>
            <p>O desfoque interativo dá a quem recebe a escolha de quando revelar a imagem.</p>
          </article>
          <article className="feature-card">
            <span className="feature-icon"><Sparkles size={20} aria-hidden="true" /></span>
            <span className="feature-number">03</span>
            <h3>Compartilhe com contexto</h3>
            <p>Links diretos e marca d’água ajudam a deixar a experiência mais cuidadosa.</p>
          </article>
        </div>
      </section>

      <section className="closing-cta">
        <div className="closing-mark"><ShieldCheck size={21} aria-hidden="true" /></div>
        <div><span className="eyebrow">PRONTO PARA COMEÇAR?</span><h2>Faça do próximo compartilhamento<br />uma escolha mais cuidadosa.</h2></div>
        <Link href="/upload" className="button-primary">
          Ir para minhas imagens <ArrowRight size={18} aria-hidden="true" />
        </Link>
      </section>

      <footer className="site-footer">
        <Link href="/" className="brand footer-brand" aria-label="VIP, página inicial">
          <span className="brand-mark">V</span><span className="brand-name">VIP<span>.</span></span>
        </Link>
        <p>Visualizador de Imagens Protegidas</p>
        <span>© {new Date().getFullYear()} VIP</span>
      </footer>
    </main>
  );
}
