// stock.js

let chartHistory = [];
let hoverIndex = -1;

document.addEventListener('DOMContentLoaded', () => {
  // Init Lucide
  if (window.lucide) {
    lucide.createIcons();
  }
  
  // Get stock symbol from HTML element
  const symbol = document.getElementById('current-stock-symbol').innerText.trim();
  
  // Fetch detailed data
  fetchStockDetail(symbol);
});

async function fetchStockDetail(symbol) {
  try {
    const response = await fetch(`/api/stocks/${symbol}`);
    if (!response.ok) throw new Error('종목 분석 데이터를 읽을 수 없습니다.');
    const stock = await response.json();
    
    chartHistory = stock.history;
    
    // 1. Render Price Trend styling
    updatePriceStyling(stock);
    
    // 2. Render Checklist
    renderChecklist(stock);
    
    // 3. Render Radial score circle
    renderScoreCircle(stock.scores.total);
    
    // 4. Render News list
    renderNews(stock.articles);
    
    // 5. Draw Canvas chart
    initChartCanvas();
    
    // Resize listener
    window.addEventListener('resize', initChartCanvas);
  } catch (error) {
    console.error('Error fetching stock detail:', error);
    document.getElementById('ai-summary-text').innerText = '데이터를 불러오는 중 에러가 발생했습니다.';
  }
}

function updatePriceStyling(stock) {
  const isUp = stock.dailyChange > 0;
  const changeClass = isUp ? 'text-up' : (stock.dailyChange < 0 ? 'text-down' : '');
  const changeSign = isUp ? '+' : '';
  
  // Update price labels
  const priceEl = document.getElementById('stock-price-lbl');
  const changeEl = document.getElementById('stock-change-lbl');
  
  priceEl.innerText = `${stock.currentPrice.toLocaleString()} 원`;
  changeEl.className = `price-change ${changeClass}`;
  changeEl.innerText = `${changeSign}${stock.dailyChange}% (전일대비 ${changeSign}${(stock.currentPrice - stock.prevClose).toLocaleString()}원)`;
}

function renderChecklist(stock) {
  const container = document.getElementById('opinion-checklist');
  container.innerHTML = '';
  
  const items = [
    {
      met: stock.conditions.return,
      metText: `최근 20일 수익률 우수 (+${stock.return20d}%)`,
      unmetText: `최근 20일 수익률 부진 (${stock.return20d}%)`
    },
    {
      met: stock.aboveSma5 && stock.aboveSma20,
      metText: '이동평균선 정배열 상승 추세 유지',
      unmetText: '이동평균선 단기 하향 이탈'
    },
    {
      met: stock.conditions.volume,
      metText: `거래량 급증 충족 (${stock.volumeIncreaseRate.toFixed(0)}%)`,
      unmetText: `거래량 증가 부족 (${stock.volumeIncreaseRate.toFixed(0)}%)`
    },
    {
      met: stock.conditions.high,
      metText: '최근 60일 신고가 돌파 완료',
      unmetText: '최근 60일 신고가 돌파 미충족'
    }
  ];
  
  items.forEach(item => {
    const div = document.createElement('div');
    div.className = `check-item ${item.met ? 'met' : 'unmet'}`;
    div.innerHTML = `
      <i data-lucide="${item.met ? 'check-circle-2' : 'x-circle'}"></i>
      <span>${item.met ? item.metText : item.unmetText}</span>
    `;
    container.appendChild(div);
  });
  
  if (window.lucide) {
    lucide.createIcons();
  }
}

function renderScoreCircle(score) {
  const valEl = document.getElementById('score-total-val');
  const circleBar = document.getElementById('score-circle-bar');
  
  valEl.innerText = score;
  
  // Set offset (Circumference = 251.2)
  const offset = 251.2 - (251.2 * score) / 100;
  circleBar.style.strokeDashoffset = offset;
  
  // Set color
  if (score >= 80) {
    circleBar.style.stroke = 'var(--color-up)';
  } else if (score >= 60) {
    circleBar.style.stroke = 'var(--color-primary)';
  } else {
    circleBar.style.stroke = 'var(--color-warning)';
  }
}

function renderNews(articles) {
  const list = document.getElementById('stock-news-list');
  list.innerHTML = '';
  
  if (!articles || articles.length === 0) {
    list.innerHTML = '<li>관련 뉴스가 존재하지 않습니다.</li>';
    return;
  }
  
  articles.forEach(art => {
    const li = document.createElement('li');
    li.className = 'news-item';
    li.innerHTML = `
      <a href="${art.link}" target="_blank" rel="noopener noreferrer" class="news-link">${art.title}</a>
      <div class="news-meta">
        <span class="news-source">${art.source}</span>
        <span class="news-dot">•</span>
        <span class="news-date">${art.pubDate}</span>
      </div>
    `;
    list.appendChild(li);
  });
}

// --- Interactive Chart logic (reused from app.js) ---
function initChartCanvas() {
  const canvas = document.getElementById('stock-canvas-chart');
  if (!canvas) return;
  
  const ctx = canvas.getContext('2d');
  const dpr = window.devicePixelRatio || 1;
  const rect = canvas.parentNode.getBoundingClientRect();
  
  canvas.width = rect.width * dpr;
  canvas.height = rect.height * dpr;
  ctx.scale(dpr, dpr);
  
  canvas.style.width = `${rect.width}px`;
  canvas.style.height = `${rect.height}px`;
  
  drawChart(canvas, ctx);
  
  canvas.onmousemove = null;
  canvas.onmouseleave = null;
  
  canvas.addEventListener('mousemove', (e) => {
    const rect = canvas.getBoundingClientRect();
    const mouseX = e.clientX - rect.left;
    const mouseY = e.clientY - rect.top;
    
    const paddingLeft = 10;
    const paddingRight = 60;
    const chartWidth = rect.width - paddingLeft - paddingRight;
    
    if (mouseX >= paddingLeft && mouseX <= paddingLeft + chartWidth && chartHistory.length > 0) {
      const candleWidth = chartWidth / chartHistory.length;
      const index = Math.floor((mouseX - paddingLeft) / candleWidth);
      
      if (index >= 0 && index < chartHistory.length) {
        hoverIndex = index;
        drawChart(canvas, ctx, mouseX, mouseY);
        showChartTooltip(e.clientX, e.clientY, chartHistory[index]);
        return;
      }
    }
    hoverIndex = -1;
    drawChart(canvas, ctx);
    hideChartTooltip();
  });
  
  canvas.addEventListener('mouseleave', () => {
    hoverIndex = -1;
    drawChart(canvas, ctx);
    hideChartTooltip();
  });
}

function drawChart(canvas, ctx, mouseX = null, mouseY = null) {
  const rect = canvas.getBoundingClientRect();
  const width = rect.width;
  const height = rect.height;
  
  ctx.clearRect(0, 0, width, height);
  if (chartHistory.length === 0) return;
  
  const paddingLeft = 10;
  const paddingRight = 60;
  const paddingTop = 25;
  const paddingBottom = 25;
  
  const chartWidth = width - paddingLeft - paddingRight;
  const chartHeight = height - paddingTop - paddingBottom;
  
  const highs = chartHistory.map(h => h.high);
  const lows = chartHistory.map(h => h.low);
  const volumes = chartHistory.map(h => h.volume);
  
  const maxPrice = Math.max(...highs);
  const minPrice = Math.min(...lows);
  const priceRange = maxPrice - minPrice;
  const padPrice = priceRange * 0.08 || 10;
  
  const scaleMaxY = maxPrice + padPrice;
  const scaleMinY = minPrice - padPrice;
  const scaleRangeY = scaleMaxY - scaleMinY;
  const maxVolume = Math.max(...volumes) || 1;
  
  function getX(index) {
    const candleWidth = chartWidth / chartHistory.length;
    return paddingLeft + index * candleWidth + candleWidth / 2;
  }
  function getY(price) {
    return paddingTop + chartHeight - ((price - scaleMinY) / scaleRangeY) * chartHeight;
  }
  
  // Grid
  ctx.strokeStyle = '#202b3d';
  ctx.lineWidth = 1;
  ctx.fillStyle = '#64748b';
  ctx.font = '9px Outfit';
  ctx.textAlign = 'left';
  
  for (let i = 0; i <= 4; i++) {
    const val = scaleMinY + (scaleRangeY / 4) * i;
    const y = getY(val);
    ctx.beginPath();
    ctx.moveTo(paddingLeft, y);
    ctx.lineTo(paddingLeft + chartWidth, y);
    ctx.stroke();
    ctx.fillText(Math.round(val).toLocaleString(), paddingLeft + chartWidth + 5, y + 3);
  }
  
  // SMAs
  const sma5Points = [];
  const sma20Points = [];
  for (let i = 0; i < chartHistory.length; i++) {
    if (i >= 4) {
      const sum = chartHistory.slice(i - 4, i + 1).reduce((s, h) => s + h.close, 0);
      sma5Points.push({ x: getX(i), y: getY(sum / 5) });
    }
    if (i >= 19) {
      const sum = chartHistory.slice(i - 19, i + 1).reduce((s, h) => s + h.close, 0);
      sma20Points.push({ x: getX(i), y: getY(sum / 20) });
    }
  }
  
  if (sma20Points.length > 1) {
    ctx.strokeStyle = '#3b82f6';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(sma20Points[0].x, sma20Points[0].y);
    for (let i = 1; i < sma20Points.length; i++) ctx.lineTo(sma20Points[i].x, sma20Points[i].y);
    ctx.stroke();
  }
  if (sma5Points.length > 1) {
    ctx.strokeStyle = '#f59e0b';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(sma5Points[0].x, sma5Points[0].y);
    for (let i = 1; i < sma5Points.length; i++) ctx.lineTo(sma5Points[i].x, sma5Points[i].y);
    ctx.stroke();
  }
  
  // Candlesticks
  const candleWidth = (chartWidth / chartHistory.length) * 0.7;
  chartHistory.forEach((day, index) => {
    const isUp = day.close >= day.open;
    const color = isUp ? '#10b981' : '#ef4444';
    const x = getX(index);
    const yOpen = getY(day.open);
    const yClose = getY(day.close);
    const yHigh = getY(day.high);
    const yLow = getY(day.low);
    
    ctx.strokeStyle = color;
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(x, yHigh);
    ctx.lineTo(x, yLow);
    ctx.stroke();
    
    ctx.fillStyle = color;
    const bodyHeight = Math.abs(yClose - yOpen) || 1;
    ctx.fillRect(x - candleWidth / 2, Math.min(yOpen, yClose), candleWidth, bodyHeight);
    
    const volHeight = (day.volume / maxVolume) * (chartHeight * 0.15);
    ctx.fillStyle = isUp ? 'rgba(16, 185, 129, 0.2)' : 'rgba(239, 68, 68, 0.2)';
    ctx.fillRect(x - candleWidth / 2, paddingTop + chartHeight - volHeight, candleWidth, volHeight);
  });
  
  // Date Labels
  ctx.fillStyle = '#64748b';
  ctx.textAlign = 'center';
  const labelInterval = Math.ceil(chartHistory.length / 5);
  chartHistory.forEach((day, index) => {
    if (index % labelInterval === 0 || index === chartHistory.length - 1) {
      const x = getX(index);
      const y = paddingTop + chartHeight + 15;
      const parts = day.date.split('-');
      ctx.fillText(`${parts[1]}/${parts[2]}`, x, y);
    }
  });
  
  // Hover Crosshair
  if (mouseX !== null && mouseY !== null && hoverIndex !== -1) {
    const x = getX(hoverIndex);
    ctx.strokeStyle = 'rgba(96, 165, 250, 0.4)';
    ctx.lineWidth = 1;
    ctx.setLineDash([4, 4]);
    ctx.beginPath();
    ctx.moveTo(x, paddingTop);
    ctx.lineTo(x, paddingTop + chartHeight);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(paddingLeft, mouseY);
    ctx.lineTo(paddingLeft + chartWidth, mouseY);
    ctx.stroke();
    ctx.setLineDash([]);
  }
}

function showChartTooltip(clientX, clientY, data) {
  const tooltip = document.getElementById('chart-tooltip');
  if (!tooltip) return;
  
  const isUp = data.close >= data.open;
  tooltip.innerHTML = `
    <span style="font-weight:700;margin-bottom:0.25rem;">${data.date}</span>
    <span>시가: <span style="font-family:Outfit">${data.open.toLocaleString()}</span></span>
    <span>고가: <span style="font-family:Outfit">${data.high.toLocaleString()}</span></span>
    <span>저가: <span style="font-family:Outfit">${data.low.toLocaleString()}</span></span>
    <span>종가: <span class="${isUp ? 'text-up' : 'text-down'}" style="font-family:Outfit;font-weight:600">${data.close.toLocaleString()}</span></span>
    <span>거래량: <span style="font-family:Outfit;color:#e2e8f0">${data.volume.toLocaleString()}</span></span>
  `;
  tooltip.classList.remove('hidden');
  
  const tWidth = tooltip.offsetWidth;
  const tHeight = tooltip.offsetHeight;
  let left = clientX + 15;
  let top = clientY - tHeight - 10;
  
  if (left + tWidth > window.innerWidth) left = clientX - tWidth - 15;
  if (top < 0) top = clientY + 15;
  
  tooltip.style.left = `${left}px`;
  tooltip.style.top = `${top}px`;
}

function hideChartTooltip() {
  const tooltip = document.getElementById('chart-tooltip');
  if (tooltip) tooltip.classList.add('hidden');
}
