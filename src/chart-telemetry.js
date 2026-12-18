import Chart from 'chart.js/auto';

let stackChart = null;
let telemetryChart = null;

export function renderPortfolioStackChart(canvas, lessons) {
  if (!canvas) return;
  if (stackChart) stackChart.destroy();

  const counts = {};
  for (const lesson of lessons) {
    for (const tag of lesson.tags || []) {
      counts[tag] = (counts[tag] || 0) + 1;
    }
  }

  const labels = Object.keys(counts);
  const values = Object.values(counts);
  const palette = ['#38bdf8', '#818cf8', '#34d399', '#fbbf24', '#f472b6', '#22d3ee', '#a78bfa'];

  stackChart = new Chart(canvas, {
    type: 'bar',
    data: {
      labels: labels.length ? labels : ['Ready for SCORM Zips'],
      datasets: [
        {
          label: 'Packages',
          data: values.length ? values : [1],
          backgroundColor: labels.map((_, i) => palette[i % palette.length]),
          borderRadius: 8,
          maxBarThickness: 32
        }
      ]
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      plugins: {
        legend: { display: false }
      },
      scales: {
        x: {
          ticks: { color: '#cbd5e1', font: { size: 11 } },
          grid: { display: false }
        },
        y: {
          beginAtZero: true,
          ticks: { stepSize: 1, color: '#94a3b8', font: { size: 11 } },
          grid: { color: 'rgba(148,163,184,0.12)' }
        }
      }
    }
  });
}

export function initTelemetryChart(canvas) {
  if (!canvas) return () => {};
  if (telemetryChart) telemetryChart.destroy();

  telemetryChart = new Chart(canvas, {
    type: 'doughnut',
    data: {
      labels: ['Score', 'Remaining'],
      datasets: [
        {
          data: [0, 100],
          backgroundColor: ['#34d399', 'rgba(148, 163, 184, 0.16)'],
          borderWidth: 0
        }
      ]
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      cutout: '72%',
      plugins: {
        legend: { display: false },
        tooltip: { enabled: true }
      }
    }
  });

  return (score) => {
    if (!telemetryChart) return;
    const clamped = score == null ? 0 : Math.max(0, Math.min(100, score));
    telemetryChart.data.datasets[0].data = [clamped, 100 - clamped];
    telemetryChart.data.datasets[0].backgroundColor[0] = clamped >= 70 ? '#34d399' : '#38bdf8';
    telemetryChart.update('none');
  };
}
