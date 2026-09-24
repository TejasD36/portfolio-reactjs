import { useEffect, useRef, useState } from "react";
import { ArrowRight } from "react-bootstrap-icons";
import { portfolioData } from "../constants/portfolioData";

const FRAME_COUNT = 64;
const FRAME_PATH = (index) => `/frames/frame-${String(index).padStart(2, "0")}.webp`;

const lerpAngle = (from, to, amount) => {
  const tau = Math.PI * 2;
  const delta = ((to - from + Math.PI) % tau + tau) % tau - Math.PI;
  return from + delta * amount;
};

export const Banner = () => {
  const canvasRef = useRef(null);
  const stageRef = useRef(null);
  const pointerRef = useRef({ x: 0, y: 0, active: false });
  const angleRef = useRef(-Math.PI / 2);
  const [framesReady, setFramesReady] = useState(false);

  useEffect(() => {
    let cancelled = false;
    const images = Array.from({ length: FRAME_COUNT }, (_, index) => {
      const image = new Image();
      image.decoding = "async";
      image.src = FRAME_PATH(index);
      return image;
    });
    const center = new Image();
    center.decoding = "async";
    center.src = "/frames/center.webp";

    Promise.all([...images, center].map((image) => new Promise((resolve) => {
      image.onload = resolve;
      image.onerror = resolve;
    }))).then(() => {
      if (!cancelled) {
        canvasRef.current.__characterImages = images;
        canvasRef.current.__characterCenter = center;
        setFramesReady(true);
      }
    });

    return () => { cancelled = true; };
  }, []);

  useEffect(() => {
    const stage = stageRef.current;
    const canvas = canvasRef.current;
    if (!stage || !canvas || !framesReady) return undefined;

    const images = canvas.__characterImages;
    const center = canvas.__characterCenter;
    const context = canvas.getContext("2d", { alpha: false });
    let animationFrame;
    let resizeFrame;

    const resize = () => {
      const rect = canvas.getBoundingClientRect();
      const pixelRatio = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.round(rect.width * pixelRatio);
      canvas.height = Math.round(rect.height * pixelRatio);
      context.setTransform(pixelRatio, 0, 0, pixelRatio, 0, 0);
    };
    const onResize = () => {
      cancelAnimationFrame(resizeFrame);
      resizeFrame = requestAnimationFrame(resize);
    };
    const onPointerMove = (event) => {
      pointerRef.current = { x: event.clientX, y: event.clientY, active: true };
    };
    const onPointerLeave = () => { pointerRef.current.active = false; };

    const draw = () => {
      const rect = canvas.getBoundingClientRect();
      const pointer = pointerRef.current;
      const faceX = rect.left + rect.width * 0.5;
      const faceY = rect.top + rect.height * 0.37;
      const dx = pointer.x - faceX;
      const dy = pointer.y - faceY;
      const distance = Math.hypot(dx, dy);
      const deadzone = Math.max(window.innerWidth, window.innerHeight) * 0.12;
      const directEyeContact = !pointer.active || distance < deadzone;
      const targetAngle = Math.atan2(dy, dx);

      if (!directEyeContact) angleRef.current = lerpAngle(angleRef.current, targetAngle, 0.26);

      // Source order is UP-RIGHT, UP, UP-LEFT ... RIGHT (frame 56).
      const frameIndex = ((Math.round(56 - (angleRef.current / (Math.PI * 2)) * FRAME_COUNT) % FRAME_COUNT) + FRAME_COUNT) % FRAME_COUNT;
      const image = directEyeContact ? center : images[frameIndex];
      if (image && image.complete) {
        // Draw exactly one opaque frame per tick. No cross-fades = no ghosting.
        const scale = Math.max(rect.width / image.naturalWidth, rect.height / image.naturalHeight);
        const drawWidth = image.naturalWidth * scale;
        const drawHeight = image.naturalHeight * scale;
        context.clearRect(0, 0, rect.width, rect.height);
        context.drawImage(image, (rect.width - drawWidth) / 2, (rect.height - drawHeight) / 2, drawWidth, drawHeight);
      }
      animationFrame = requestAnimationFrame(draw);
    };

    resize();
    stage.addEventListener("pointermove", onPointerMove, { passive: true });
    stage.addEventListener("pointerleave", onPointerLeave, { passive: true });
    window.addEventListener("resize", onResize, { passive: true });
    animationFrame = requestAnimationFrame(draw);
    return () => {
      cancelAnimationFrame(animationFrame);
      cancelAnimationFrame(resizeFrame);
      stage.removeEventListener("pointermove", onPointerMove);
      stage.removeEventListener("pointerleave", onPointerLeave);
      window.removeEventListener("resize", onResize);
    };
  }, [framesReady]);

  return (
    <section className="banner luxury-hero" id="home">
      <nav className="hero-nav" aria-label="Primary navigation">
        <a className="hero-mark" href="#home" aria-label="Tejas Dudhal home">TD<span>.</span></a>
        <div className="hero-nav-links">
          <a href="#projects">[ WORK ]</a>
          <a href="#skills">[ ABOUT ]</a>
          <a href="#connect">[ CONTACT ]</a>
        </div>
      </nav>
      <div className="character-stage" ref={stageRef} aria-label="Interactive character portrait. Move your cursor around the face.">
        <canvas ref={canvasRef} className="character-canvas" aria-hidden="true" />
      </div>
      <div className="hero-overlay" aria-hidden="true" />
      <div className="hero-content">
        <div className="hero-kicker">Available for select projects <span className="status-dot" /></div>
        <h1><span>Hi, I’m</span><strong>Tejas</strong></h1>
        <p className="hero-lede">Full Stack Developer crafting expressive digital products, thoughtful mobile experiences, and systems that feel effortless to use.</p>
        <div className="hero-actions">
          <a className="hero-pill hero-pill-solid" href={portfolioData.resume.url} target="_blank" rel="noopener noreferrer">Resume <ArrowRight size={17} /></a>
          <a className="hero-pill hero-pill-glass" href="#connect">Let’s Talk <ArrowRight size={17} /></a>
        </div>
      </div>
      <div className="hero-scroll">SCROLL TO EXPLORE <span>↓</span></div>
    </section>
  );
};
