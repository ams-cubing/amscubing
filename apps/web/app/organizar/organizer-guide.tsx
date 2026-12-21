"use client";

import { useRef, useState } from "react";
import Image from "next/image";

import { Checkbox } from "@workspace/ui/components/checkbox";
import { Label } from "@workspace/ui/components/label";
import {
  Stepper,
  StepperContent,
  StepperItem,
  StepperList,
  StepperTrigger,
} from "@workspace/ui/components/stepper";

import { documents, preparationItems, stages } from "./content";

export function OrganizerGuide({ calendarUrl }: { calendarUrl: string }) {
  const [current, setCurrent] = useState(0);
  const [visited, setVisited] = useState<number[]>([0]);
  const [checked, setChecked] = useState<boolean[]>(
    preparationItems.map(() => false),
  );
  const heading = useRef<HTMLHeadingElement>(null);
  const stageSection = useRef<HTMLElement>(null);
  const stage = stages[current]!;
  const count = checked.filter(Boolean).length;

  function goTo(index: number) {
    setCurrent(index);
    setVisited((previous) =>
      previous.includes(index) ? previous : [...previous, index],
    );
    // Focus remains stable while React replaces the stage content.
    heading.current?.focus({ preventScroll: true });
    if (window.matchMedia("(max-width: 760px)").matches) {
      stageSection.current?.scrollIntoView({
        behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches
          ? "instant"
          : "smooth",
        block: "start",
      });
    }
  }

  return (
    <div className="organizer-guide">
      <section className="hero">
        <div className="wrap hero-grid">
          <div>
            <p className="eyebrow">De tu idea a una competencia AMS</p>
            <h1>
              Construye algo
              <br />
              grande para
              <br />
              tu comunidad.
            </h1>
            <p>
              Organizar empieza mucho antes del calendario. Descubre qué
              preparar y recorre el camino junto a tu equipo y un delegado WCA.
            </p>
            <div className="actions">
              <a className="button" href="#recorrido">
                Empezar el recorrido ↓
              </a>
              <a className="button outline" href="#lecturas">
                Ver documentos
              </a>
            </div>
            <div className="intro-scroll">
              6 etapas · Sin registro · A tu ritmo
            </div>
          </div>
          <div className="orbital" aria-hidden="true">
            <div className="orbit-ring" />
            <div className="orbit-ring two" />
            <div className="tag a">01 · Una idea compartida</div>
            <div className="cube">
              <Image
                src="/organizar/cubo.svg"
                alt=""
                width={240}
                height={225}
              />
            </div>
            <div className="tag b">Tu comunidad crece ↗</div>
            <div className="tag c">Equipo + propósito</div>
          </div>
        </div>
      </section>
      <div className="wrap">
        <div className="stats">
          {[
            ["↗", "3 meses", "Anticipación mínima · Debutante y Avanzado"],
            ["◎", "15 personas", "Comunidad activa · Localidades nuevas"],
            ["＋", "Un equipo", "Organizadores y delegado, en conjunto"],
          ].map(([mark, value, label]) => (
            <div className="stat" key={value}>
              <span className="dot" aria-hidden="true">
                {mark}
              </span>
              <div>
                <strong>{value}</strong>
                <small>{label}</small>
              </div>
            </div>
          ))}
        </div>
        <div id="recorrido" className="routehead">
          <div>
            <p className="eyebrow">Tu ruta como organizador</p>
            <h2>Una etapa a la vez.</h2>
          </div>
          <p>
            Explora los pasos en cualquier orden.
            <br />
            No es un examen ni una autorización.
          </p>
        </div>
        <Stepper
          value={stage.number}
          onValueChange={(value) => {
            const index = stages.findIndex((item) => item.number === value);
            if (index >= 0 && index !== current) goTo(index);
          }}
          orientation="vertical"
          activationMode="manual"
          className="layout"
        >
          <nav className="steps" aria-label="Etapas de la guía">
            <div className="rail-label">EL CAMINO COMPLETO</div>
            <StepperList className="contents">
              {stages.map((item, index) => (
                <StepperItem
                  key={item.number}
                  value={item.number}
                  className="contents"
                >
                  <StepperTrigger
                    className={`step justify-start focus-visible:ring-0 ${current === index ? "active" : ""} ${visited.includes(index) ? "seen" : ""}`}
                  >
                    <em>{item.number}</em>
                    <span>{item.title}</span>
                  </StepperTrigger>
                </StepperItem>
              ))}
            </StepperList>
            <div className="rail-foot">
              Conoce el proceso.
              <br />
              Prepara tu propuesta.
              <br />
              Conversa con tu delegado.
            </div>
          </nav>
          <StepperContent
            value={stage.number}
            asChild
            aria-labelledby="stage-title"
          >
            <section className="lesson" ref={stageSection}>
              <div className="lesson-top">
                <span className="status">ESTÁS EXPLORANDO</span>
                <span className="counter">
                  {stage.number} <span style={{ color: "#a5adb7" }}>/ 06</span>
                </span>
              </div>
              <div
                className="progress"
                role="progressbar"
                aria-label="Posición en el recorrido"
                aria-valuenow={current + 1}
                aria-valuemin={1}
                aria-valuemax={6}
              >
                <span style={{ width: `${((current + 1) / 6) * 100}%` }} />
              </div>
              <div className="stage-header">
                <div>
                  <p className="eyebrow">{stage.kicker}</p>
                  <h2 ref={heading} tabIndex={-1} id="stage-title">
                    {stage.title}
                  </h2>
                  <p>{stage.intro}</p>
                </div>
                <div className="stage-art">
                  <Image
                    src={`/organizar/paso-${current + 1}.svg`}
                    alt=""
                    width={240}
                    height={180}
                  />
                </div>
              </div>
              <div className="tips" key={stage.number}>
                {stage.items.map((item, index) => (
                  <div
                    className="tip"
                    key={item}
                    style={{ animationDelay: `${index * 70}ms` }}
                  >
                    <i aria-hidden="true">0{index + 1}</i>
                    <span>{item}</span>
                  </div>
                ))}
              </div>
              <p className="source">{stage.source}</p>
              <div className="actions">
                {current > 0 ? (
                  <button
                    type="button"
                    className="button outline"
                    onClick={() => goTo(current - 1)}
                  >
                    ← Anterior
                  </button>
                ) : (
                  <span className="reading-note">
                    Buen comienzo. Tu equipo es la base.
                  </span>
                )}
                {current < stages.length - 1 ? (
                  <button
                    type="button"
                    className="button"
                    onClick={() => goTo(current + 1)}
                  >
                    Siguiente etapa →
                  </button>
                ) : (
                  <a className="button" href="#preparacion">
                    Revisar mi preparación ↓
                  </a>
                )}
              </div>
            </section>
          </StepperContent>
        </Stepper>
        <section className="next" id="preparacion">
          <div>
            <p className="eyebrow">Tu siguiente paso</p>
            <h2>
              ¿Qué tienes listo
              <br />
              para conversar?
            </h2>
            <p>
              Marca lo que ya trabajaste. Si falta algo, usa la guía para
              preparar tu propuesta.
            </p>
            <div className="actions">
              <a className="button" href={calendarUrl}>
                Continuar al calendario ↗
              </a>
            </div>
            <p className="reading-note">
              La solicitud se revisa con el delegado. Esta lista no aprueba ni
              reserva una competencia.
            </p>
          </div>
          <div>
            <div className="checks">
              {preparationItems.map((item, index) => (
                <Label key={item} className="leading-[inherit] font-normal">
                  <Checkbox
                    checked={checked[index]}
                    onCheckedChange={() =>
                      setChecked((previous) =>
                        previous.map((value, i) =>
                          i === index ? !value : value,
                        ),
                      )
                    }
                  />
                  <span>{item}</span>
                </Label>
              ))}
            </div>
            <div className="checktrack" aria-hidden="true">
              <span
                style={{ width: `${(count / preparationItems.length) * 100}%` }}
              />
            </div>
            <p aria-live="polite">
              {count} de {preparationItems.length} puntos preparados · Lista
              orientativa
            </p>
          </div>
        </section>
        <section id="lecturas" className="more">
          <p className="eyebrow">Las fuentes de esta guía</p>
          <h2>El detalle importa.</h2>
          <div className="sources-grid">
            {documents.map((document) => (
              <article className="ref-card" key={document.file}>
                <span>DOCUMENTO DE REFERENCIA</span>
                <h3>{document.title}</h3>
                <p>{document.version}</p>
                <p>{document.description}</p>
                <div className="doc-actions">
                  <a
                    href={`/organizar/documentos/${document.file}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    aria-label={`Ver PDF de ${document.title} en una pestaña nueva`}
                  >
                    Ver PDF ↗
                  </a>
                  <a
                    href={`/organizar/documentos/${document.file}`}
                    download={document.file}
                    aria-label={`Descargar ${document.title}`}
                  >
                    Descargar ↓
                  </a>
                </div>
              </article>
            ))}
          </div>
          <p className="notice">
            Resumen editorial de los documentos compartidos. El Handbook es
            educativo y no sustituye las políticas ni el Reglamento WCA. El
            Código AMS define obligaciones para sus miembros y afiliados.
            Confirma con el delegado las versiones aplicables y cualquier
            excepción.
          </p>
        </section>
      </div>
    </div>
  );
}
