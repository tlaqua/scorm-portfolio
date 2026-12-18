import Matter from 'matter-js';

const PILL_COLORS = ['#38bdf8', '#818cf8', '#34d399', '#f472b6', '#fbbf24', '#a78bfa', '#22d3ee', '#fb7185'];

export function initMatterSkills(container, tags, onSelectTag) {
  if (!container) return;
  container.innerHTML = '';

  const width = container.clientWidth || 560;
  const height = container.clientHeight || 210;

  const { Engine, Render, Runner, Bodies, Composite, Mouse, MouseConstraint, Events, Query } = Matter;
  const engine = Engine.create({ gravity: { x: 0, y: 0.75 } });

  const render = Render.create({
    element: container,
    engine,
    options: {
      width,
      height,
      wireframes: false,
      background: 'transparent',
      pixelRatio: Math.min(window.devicePixelRatio || 1, 2)
    }
  });

  // Invisible boundary walls
  const wallOpts = { isStatic: true, render: { visible: false } };
  const walls = [
    Bodies.rectangle(width / 2, height + 25, width + 80, 50, wallOpts),
    Bodies.rectangle(width / 2, -25, width + 80, 50, wallOpts),
    Bodies.rectangle(-25, height / 2, 50, height + 80, wallOpts),
    Bodies.rectangle(width + 25, height / 2, 50, height + 80, wallOpts)
  ];

  const skillList = tags.length ? tags : ['SCORM 1.2', 'SCORM 2004', 'Three.js', 'Matter.js', 'p5.js', 'Chart.js', 'GSAP', 'Rive'];
  const pillBodies = skillList.map((label, idx) => {
    const pillW = Math.max(82, label.length * 9.5 + 28);
    const pillH = 34;
    const x = 60 + ((idx * 105) % Math.max(120, width - 120));
    const y = 30 + (idx % 3) * 38;
    const body = Bodies.rectangle(x, y, pillW, pillH, {
      chamfer: { radius: 16 },
      restitution: 0.65,
      friction: 0.08,
      render: { fillStyle: 'transparent', strokeStyle: 'transparent' }
    });
    body.plugin = { label, width: pillW, height: pillH, color: PILL_COLORS[idx % PILL_COLORS.length] };
    return body;
  });

  Composite.add(engine.world, [...walls, ...pillBodies]);

  const mouse = Mouse.create(render.canvas);
  const mouseConstraint = MouseConstraint.create(engine, {
    mouse,
    constraint: { stiffness: 0.25, render: { visible: false } }
  });
  Composite.add(engine.world, mouseConstraint);
  render.mouse = mouse;

  // Distinguish click from drag so clicking a physics pill filters lessons
  let downPos = null;
  render.canvas.addEventListener('pointerdown', (e) => {
    downPos = { x: e.clientX, y: e.clientY };
  });
  render.canvas.addEventListener('pointerup', (e) => {
    if (!downPos) return;
    const dist = Math.hypot(e.clientX - downPos.x, e.clientY - downPos.y);
    downPos = null;
    if (dist < 6) {
      const rect = render.canvas.getBoundingClientRect();
      const pt = { x: e.clientX - rect.left, y: e.clientY - rect.top };
      const hits = Query.point(pillBodies, pt);
      if (hits.length > 0 && hits[0].plugin?.label) {
        onSelectTag(hits[0].plugin.label);
      }
    }
  });

  // Crisp custom pill rendering
  Events.on(render, 'afterRender', () => {
    const ctx = render.context;
    ctx.save();
    for (const body of pillBodies) {
      const { label, width: pw, height: ph, color } = body.plugin;
      ctx.save();
      ctx.translate(body.position.x, body.position.y);
      ctx.rotate(body.angle);

      const r = ph / 2;
      ctx.beginPath();
      ctx.roundRect(-pw / 2, -ph / 2, pw, ph, r);
      ctx.fillStyle = 'rgba(15, 23, 42, 0.92)';
      ctx.fill();
      ctx.lineWidth = 1.6;
      ctx.strokeStyle = color;
      ctx.stroke();

      ctx.fillStyle = '#f8fafc';
      ctx.font = '600 12.5px system-ui, -apple-system, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(label, 0, 0.5);
      ctx.restore();
    }
    ctx.restore();
  });

  Render.run(render);
  const runner = Runner.create();
  Runner.run(runner, engine);
}
