import React from "react";
import {
  ArrowRight,
  BookOpen,
  CalendarDays,
  Check,
  Clock3,
  Headphones,
  Monitor,
  Music2,
  Users,
} from "lucide-react";
import { SonoramaIcon } from "./components/CfaLogo";

const features = [
  {
    icon: CalendarDays,
    title: "Cultos y equipo",
    text: "Programa los horarios, asigna turnos y comparte el orden de cada culto.",
  },
  {
    icon: Headphones,
    title: "Repertorio y ensayos",
    text: "Organiza las canciones, practica con el atril y ajusta el tono para tu equipo.",
  },
  {
    icon: Monitor,
    title: "Biblia y proyección",
    text: "Encuentra una cita y envíala a pantalla u OBS junto con letras e imágenes.",
  },
];

function ProductPreview() {
  return (
    <div className="landingPreview" aria-hidden="true">
      <div className="landingAppBar">
        <span>
          <SonoramaIcon useGradient={false} /> Sonorama
        </span>
        <span>
          <Users /> Equipo de alabanza
        </span>
      </div>
      <div className="landingPreviewBody">
        <div className="landingPreviewNav">
          <CalendarDays />
          <Music2 />
          <BookOpen />
          <Monitor />
        </div>
        <div className="landingPreviewContent">
          <div className="landingPreviewHero">
            <span>Próximo culto</span>
            <strong>Culto del domingo</strong>
            <span>
              <Clock3 /> 10:00 a. m. <span>·</span> <Users /> Equipo de alabanza
            </span>
          </div>
          <div className="landingPreviewSongs">
            <strong>
              <Music2 /> Repertorio
            </strong>
            {[
              ["Suenen dulces himnos", "D"],
              ["Firmes y adelante", "G"],
              ["Santo, santo, santo", "C"],
            ].map(([title, key], index) => (
              <div key={title}>
                <span>{index + 1}</span>
                <b>{title}</b>
                <span>{key}</span>
              </div>
            ))}
          </div>
        </div>
      </div>
      <div className="landingPreviewLive">
        <span>
          <i /> Proyección
        </span>
        <strong>Jehová es mi pastor</strong>
        <small>Salmos 23:1 · RV1909</small>
      </div>
    </div>
  );
}

export function Landing() {
  return (
    <div className="landing" id="portada">
      <header className="landingHeader landingWidth">
        <a
          className="landingBrand"
          href="#portada"
          aria-label="Sonorama, portada"
        >
          <SonoramaIcon useGradient={false} />
          <span>
            <strong>Sonorama</strong>
            <small>Alabanza &amp; Adoración</small>
          </span>
        </a>
        <nav aria-label="Navegación de la portada">
          <a className="landingNavFeatures" href="#funciones">
            Funciones
          </a>
          <a
            className="landingButton landingOutline"
            href="?panel=1&amp;acceso=1"
          >
            Iniciar sesión <ArrowRight />
          </a>
        </nav>
      </header>
      <main>
        <section
          className="landingHero landingWidth"
          aria-labelledby="landing-title"
        >
          <div className="landingCopy">
            <p className="landingOverline">
              <Music2 /> Para iglesias y equipos de alabanza
            </p>
            <h1 id="landing-title">
              Prepara el culto.
              <br />
              <em>Proyecta en vivo.</em>
            </h1>
            <p>
              Organiza al equipo, ensaya el repertorio y proyecta las canciones
              y la Biblia desde Sonorama.
            </p>
            <div className="landingActions">
              <a className="landingButton landingPrimary" href="?panel=1">
                Abrir el panel <ArrowRight />
              </a>
              <a className="landingTextLink" href="#funciones">
                Ver funciones
              </a>
            </div>
            <span className="landingCompatibility">
              <Check /> En el computador o el celular
            </span>
          </div>
          <ProductPreview />
        </section>
        <section
          className="landingFeatures"
          id="funciones"
          aria-labelledby="features-title"
        >
          <div className="landingWidth">
            <h2 id="features-title">Del ensayo al culto</h2>
            <div className="landingFeatureGrid">
              {features.map(({ icon: Icon, title, text }) => (
                <article key={title}>
                  <span className="landingFeatureIcon">
                    <Icon />
                  </span>
                  <div>
                    <h3>{title}</h3>
                    <p>{text}</p>
                  </div>
                </article>
              ))}
            </div>
          </div>
        </section>
      </main>
      <footer className="landingFooter landingWidth">
        <span>Sonorama · Alabanza &amp; Adoración</span>
        <a href="?panel=1&amp;acceso=1">
          Acceder a mi iglesia <ArrowRight />
        </a>
      </footer>
    </div>
  );
}
