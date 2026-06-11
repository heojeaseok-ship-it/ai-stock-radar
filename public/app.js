// app.js

// --- Global Application State ---
let stocksList = [];       // Cache of stock summaries from API
let selectedStock = null;  // Detailed stock object currently selected
let watchlist = [];        // Array of watchlisted symbols
let alertSoundEnabled = true;
let mockIndices = {
  kospi: { value: 2582.40, change: 1.12 },
  kosdaq: { value: 852.15, change: -0.24 },
  nasdaq: { value: 16422.80, change: 0.85 }
};
let activeRadarTab = 'top10'; // 'top10', 'danger', 'watchlist', 'all'

// Canvas Chart State
let chartHistory = [];
let hoverIndex = -1;

// --- Initialize App ---
document.addEventListener('DOMContentLoaded', () => {
  // Load Watchlist from localStorage
  const savedWatchlist = localStorage.getItem('radar_watchlist');
  if (savedWatchlist) {
    watchlist = JSON.parse(savedWatchlist);
  }
  
  // Icon init
  lucide.createIcons();
  
  // Fetch initial market data
  fetchStocks();
  
  // Bind UI Events
  setupEventListeners();
  
  // Start simulation loops (indices, stock price ticks, background alerts)
  startSimulation();
});

// --- API Calls ---
async function fetchStocks() {
  const refreshIcon = document.getElementById('refresh-icon');
  if (refreshIcon) refreshIcon.classList.add('animate-spin');
  
  try {
    const response = await fetch('/api/stocks');
    if (!response.ok) throw new Error('데이터 로드에 실패했습니다.');
    const data = await response.json();
    
    stocksList = data.stocks;
    document.getElementById('last-update-time').innerText = data.lastUpdated;
    
    // Bind Top Summary Cards Data
    bindSummaryCards();
    
    // Render the radar table
    renderRadarTable();
    
    // Update Watchlist UI with newly loaded data
    renderWatchlist();
    
    // Update Market Trend counts
    updateMarketTrendSummary();

    // Select the first stock by default if none is selected
    if (!selectedStock && stocksList.length > 0) {
      const defaultStock = stocksList.find(s => s.meetsAllConditions) || stocksList[0];
      selectStock(defaultStock.symbol);
    }
  } catch (error) {
    showToast('오류', error.message || '데이터를 불러올 수 없습니다.', 'warning');
    console.error(error);
  } finally {
    if (refreshIcon) refreshIcon.classList.remove('animate-spin');
  }
}

async function selectStock(symbol) {
  const detailContent = document.getElementById('detail-content');
  const emptyState = document.getElementById('empty-detail-state');
  const overlay = document.getElementById('detail-loading-overlay');
  
  if (overlay) overlay.classList.remove('hidden');
  
  try {
    const response = await fetch(`/api/stocks/${symbol}`);
    if (!response.ok) throw new Error('종목 정보를 불러올 수 없습니다.');
    const stock = await response.json();
    
    selectedStock = stock;
    chartHistory = stock.history;
    
    // Switch UI view from empty state to content
    if (emptyState) emptyState.classList.add('hidden');
    if (detailContent) detailContent.classList.remove('hidden');
    
    // Fill Text Elements
    document.getElementById('stock-symbol').innerText = stock.symbol.replace(/\.KS|\.KQ/, '');
    document.getElementById('stock-name').innerText = stock.name;
    document.getElementById('selected-stock-cap').innerText = `시가총액: ${(stock.marketCap).toLocaleString()} 억 원 (시총 조건 충족)`;
    
    // Update price and change formatting
    updateDetailPriceUI(stock);

    // Watchlist Star Icon State
    const starBtn = document.getElementById('btn-watchlist-toggle');
    if (watchlist.includes(stock.symbol)) {
      starBtn.classList.add('active');
    } else {
      starBtn.classList.remove('active');
    }
    
    // AI Investment Opinion and Attractiveness
    updateOpinionUI(stock);

    // AI Summary
    document.getElementById('ai-summary-text').innerText = stock.summary;
    
    // AI Score Progress
    updateScoreUI(stock.scores);
    
    // News list
    renderNews(stock.articles);
    
    // Canvas Chart Rendering
    initChartCanvas();
    
    // Highlight selected row in table
    highlightSelectedRow(symbol);
  } catch (error) {
    showToast('오류', error.message, 'warning');
    console.error(error);
  } finally {
    if (overlay) overlay.classList.add('hidden');
  }
}

async function triggerManualRefresh() {
  const refreshIcon = document.getElementById('refresh-icon');
  if (refreshIcon) refreshIcon.classList.add('animate-spin');
  
  try {
    const response = await fetch('/api/refresh', { method: 'POST' });
    if (!response.ok) throw new Error('새로고침을 실행할 수 없습니다.');
    const data = await response.json();
    showToast('갱신 완료', '실시간 주식 정보가 반영되었습니다.', 'success');
    fetchStocks();
  } catch (error) {
    showToast('새로고침 실패', error.message, 'warning');
  } finally {
    if (refreshIcon) refreshIcon.classList.remove('animate-spin');
  }
}

// --- UI Rendering ---

function bindSummaryCards() {
  if (stocksList.length === 0) return;
  
  // 1. 오늘의 AI 픽 (Rank 1 stock)
  const aiPick = [...stocksList].sort((a, b) => b.scores.total - a.scores.total)[0];
  document.getElementById('pick-stock-name').innerText = aiPick.name;
  document.getElementById('pick-stock-score').innerText = `${aiPick.scores.total}점`;
  document.getElementById('pick-stock-desc').innerText = `20일수익: ${aiPick.return20d > 0 ? '+' : ''}${aiPick.return20d}%, ${aiPick.opinion}`;
  
  // 2. 거래량 폭발 (Volume Surge 1st)
  const volExplode = [...stocksList].sort((a, b) => b.volumeIncreaseRate - a.volumeIncreaseRate)[0];
  document.getElementById('vol-stock-name').innerText = volExplode.name;
  document.getElementById('vol-stock-val').innerText = `+${volExplode.volumeIncreaseRate.toFixed(0)}%`;
  document.getElementById('vol-stock-desc').innerText = `현재가: ${volExplode.currentPrice.toLocaleString()}원, 수급 폭발`;

  // 3. 신고가 돌파 (Breakout 1st)
  const breakout = [...stocksList].sort((a, b) => b.breakoutPct - a.breakoutPct)[0];
  document.getElementById('break-stock-name').innerText = breakout.name;
  document.getElementById('break-stock-val').innerText = `+${breakout.breakoutPct.toFixed(1)}%`;
  document.getElementById('break-stock-desc').innerText = breakout.is60dHighBreakout ? '60일 신고가 위 상승 랠리' : '신고가 저항 소화 완료';

  // 4. 위험 경보 (Danger Score 1st)
  const dangerStock = [...stocksList].sort((a, b) => b.dangerScore - a.dangerScore)[0];
  document.getElementById('danger-stock-name').innerText = dangerStock.name;
  document.getElementById('danger-stock-score').innerText = `${dangerStock.dangerScore}점`;
  document.getElementById('danger-stock-desc').innerText = dangerStock.dangerReason;

  // 5. 관심종목 현황
  const wlBadge = document.getElementById('wl-count-val');
  wlBadge.innerText = `${watchlist.length}개`;
  
  let wlAvgReturn = 0;
  let count = 0;
  watchlist.forEach(sym => {
    const s = stocksList.find(x => x.symbol === sym);
    if (s) {
      wlAvgReturn += s.dailyChange;
      count++;
    }
  });
  const avgChg = count > 0 ? (wlAvgReturn / count).toFixed(2) : '0.00';
  document.getElementById('wl-desc-summary').innerText = `오늘 평균 등락률: ${avgChg > 0 ? '+' : ''}${avgChg}%`;
}

function renderRadarTable() {
  const tbody = document.getElementById('radar-table-body');
  tbody.innerHTML = '';
  
  // Set headers dynamically
  const thead = document.querySelector('#stock-radar-table thead tr');
  if (activeRadarTab === 'danger') {
    thead.innerHTML = `
      <th class="col-rank">순위</th>
      <th class="col-name">종목명</th>
      <th class="col-price">현재가 (원)</th>
      <th class="col-change">등락률</th>
      <th class="col-volume-val" style="text-align:right;padding-right:1.5rem;">거래량 변화</th>
      <th class="col-desc" style="width:200px;">위험 사유</th>
      <th class="col-score" style="text-align:center;">위험 점수</th>
    `;
  } else if (activeRadarTab === 'watchlist') {
    thead.innerHTML = `
      <th class="col-rank">순위</th>
      <th class="col-name">종목명</th>
      <th class="col-price">현재가 (원)</th>
      <th class="col-change">오늘의 변화</th>
      <th class="col-volume" style="text-align:right;padding-right:1.5rem;">AI 점수 변동</th>
      <th class="col-return">거래량 변화</th>
      <th class="col-score" style="text-align:center;">AI 투자 의견</th>
    `;
  } else {
    thead.innerHTML = `
      <th class="col-rank">순위</th>
      <th class="col-name">종목명</th>
      <th class="col-price">현재가 (원)</th>
      <th class="col-change">등락률</th>
      <th class="col-volume">거래량 증가율</th>
      <th class="col-return">최근 20일</th>
      <th class="col-score">AI 점수</th>
    `;
  }
  
  // Filter stocks depending on active tab
  let filtered = [];
  if (activeRadarTab === 'top10') {
    filtered = stocksList.slice(0, 10);
  } else if (activeRadarTab === 'danger') {
    filtered = [...stocksList].sort((a, b) => b.dangerScore - a.dangerScore).slice(0, 10);
  } else if (activeRadarTab === 'watchlist') {
    filtered = stocksList.filter(s => watchlist.includes(s.symbol));
  } else if (activeRadarTab === 'all') {
    filtered = [...stocksList];
  }
  
  if (filtered.length === 0) {
    let msg = '분석 대상 종목이 존재하지 않습니다.';
    if (activeRadarTab === 'watchlist') msg = '즐겨찾기한 관심종목이 없습니다. 별표 아이콘을 클릭해 보세요.';
    tbody.innerHTML = `<tr><td colspan="7" class="loading-state">${msg}</td></tr>`;
    return;
  }
  
  filtered.forEach((stock, index) => {
    const tr = document.createElement('tr');
    tr.setAttribute('data-symbol', stock.symbol);
    if (selectedStock && selectedStock.symbol === stock.symbol) {
      tr.classList.add('active-row');
    }
    
    tr.addEventListener('click', () => {
      selectStock(stock.symbol);
      if (window.innerWidth <= 768) {
        switchMobileTab('tab-analysis');
      }
    });
    
    const changeClass = stock.dailyChange > 0 ? 'text-up' : (stock.dailyChange < 0 ? 'text-down' : '');
    const changeSign = stock.dailyChange > 0 ? '+' : '';
    
    if (activeRadarTab === 'danger') {
      const isHighDanger = stock.dangerScore >= 60 ? 'high-score' : '';
      tr.innerHTML = `
        <td class="col-rank">${index + 1}</td>
        <td class="col-name">${stock.name}</td>
        <td class="col-price">${stock.currentPrice.toLocaleString()}</td>
        <td class="col-change ${changeClass}">${changeSign}${stock.dailyChange}%</td>
        <td class="col-volume-val" style="text-align:right;padding-right:1.5rem;color:var(--color-text-sub);">${stock.volumeIncreaseRate.toFixed(0)}%</td>
        <td class="col-desc" style="font-size:0.75rem;color:var(--color-down);font-weight:600;">${stock.dangerReason}</td>
        <td class="col-score"><span class="badge-danger-score">${stock.dangerScore}</span></td>
      `;
    } else if (activeRadarTab === 'watchlist') {
      // Simulate score change based on ticker name hash
      const seedVal = stock.name.charCodeAt(0) % 5;
      const scoreChangeText = seedVal > 2 ? `<span class="text-up" style="font-size:0.75rem;">(+${seedVal})</span>` : (seedVal === 0 ? '<span style="font-size:0.75rem;color:var(--color-text-muted);">(-)</span>' : `<span class="text-down" style="font-size:0.75rem;">(-${seedVal})</span>`);
      
      tr.innerHTML = `
        <td class="col-rank">${index + 1}</td>
        <td class="col-name">${stock.name}</td>
        <td class="col-price">${stock.currentPrice.toLocaleString()}</td>
        <td class="col-change ${changeClass}">${changeSign}${stock.dailyChange}%</td>
        <td class="col-volume-val" style="text-align:right;padding-right:1.5rem;font-family:Outfit;font-weight:600;">${stock.scores.total} ${scoreChangeText}</td>
        <td class="col-return text-up">${stock.volumeIncreaseRate.toFixed(0)}%</td>
        <td class="col-score"><span class="badge-score" style="background:var(--bg-input);border:1px solid var(--border-color);color:var(--color-text-main);font-size:0.7rem;padding:0.25rem 0.45rem;">${stock.opinion.replace('AI ', '')}</span></td>
      `;
    } else {
      const meetsBadge = stock.meetsAllConditions ? `<span class="meets-badge">조건 충족</span>` : '';
      const isHighScore = stock.scores.total >= 80 ? 'high-score' : '';
      
      tr.innerHTML = `
        <td class="col-rank">${index + 1}</td>
        <td class="col-name">${stock.name}${meetsBadge}</td>
        <td class="col-price">${stock.currentPrice.toLocaleString()}</td>
        <td class="col-change ${changeClass}">${changeSign}${stock.dailyChange}%</td>
        <td class="col-volume text-up">${stock.volumeIncreaseRate.toFixed(0)}%</td>
        <td class="col-return ${stock.return20d > 0 ? 'text-up' : (stock.return20d < 0 ? 'text-down' : '')}">${stock.return20d > 0 ? '+' : ''}${stock.return20d}%</td>
        <td class="col-score"><span class="badge-score ${isHighScore}">${stock.scores.total}</span></td>
      `;
    }
    
    tbody.appendChild(tr);
  });
}

function updateDetailPriceUI(stock) {
  const changeClass = stock.dailyChange > 0 ? 'text-up' : (stock.dailyChange < 0 ? 'text-down' : '');
  const changeSign = stock.dailyChange > 0 ? '+' : '';
  
  const priceEl = document.getElementById('stock-price');
  const changeEl = document.getElementById('stock-change');
  
  priceEl.innerText = `${stock.currentPrice.toLocaleString()} 원`;
  changeEl.className = `price-change ${changeClass}`;
  changeEl.innerText = `${changeSign}${stock.dailyChange}% (전일대비 ${changeSign}${(stock.currentPrice - stock.prevClose).toLocaleString()}원)`;
}

function updateOpinionUI(stock) {
  const opinionVal = document.getElementById('opinion-badge-val');
  const attractLbl = document.getElementById('attract-level-lbl').querySelector('strong');
  const checklist = document.getElementById('opinion-checklist');
  
  opinionVal.innerText = stock.opinion;
  attractLbl.innerText = stock.attractiveness;
  
  // Set badge color depending on opinion
  opinionVal.style.color = '';
  if (stock.opinion.includes('강력')) opinionVal.style.color = 'var(--color-up)';
  else if (stock.opinion.includes('급등')) opinionVal.style.color = 'var(--color-primary-hover)';
  else if (stock.opinion.includes('관찰')) opinionVal.style.color = 'var(--color-warning)';
  else if (stock.opinion.includes('위험')) opinionVal.style.color = 'var(--color-down)';
  
  // Render condition checklist met/unmet
  checklist.innerHTML = `
    <div class="check-item ${stock.conditions.return ? 'met' : 'unmet'}">
      <i data-lucide="${stock.conditions.return ? 'check-circle-2' : 'x-circle'}"></i>
      <span>최근 20일 수익률 우수 (+${stock.return20d}%)</span>
    </div>
    <div class="check-item ${stock.aboveSma5 && stock.aboveSma20 ? 'met' : 'unmet'}">
      <i data-lucide="${stock.aboveSma5 && stock.aboveSma20 ? 'check-circle-2' : 'x-circle'}"></i>
      <span>이동평균선 정배열 상승 흐름</span>
    </div>
    <div class="check-item ${stock.conditions.volume ? 'met' : 'unmet'}">
      <i data-lucide="${stock.conditions.volume ? 'check-circle-2' : 'x-circle'}"></i>
      <span>거래량 급증 만족 (${stock.volumeIncreaseRate.toFixed(0)}%)</span>
    </div>
    <div class="check-item ${stock.conditions.high ? 'met' : 'unmet'}">
      <i data-lucide="${stock.conditions.high ? 'check-circle-2' : 'x-circle'}"></i>
      <span>60일 신고가 돌파 완료</span>
    </div>
  `;
  lucide.createIcons();
}

function updateScoreUI(scores) {
  const scoreValEl = document.getElementById('score-total-val');
  const ratingTextEl = document.getElementById('score-rating-text');
  const circleBar = document.getElementById('score-circle-bar');
  
  scoreValEl.innerText = scores.total;
  
  let rating = '중립 패턴';
  if (scores.total >= 85) rating = '강력 매수 후보';
  else if (scores.total >= 70) rating = '관심 매수 후보';
  else if (scores.total < 45) rating = '추세 약세 상태';
  
  ratingTextEl.innerText = rating;
  
  // Set stroke-dashoffset (Circumference = 251.2)
  const offset = 251.2 - (251.2 * scores.total) / 100;
  circleBar.style.strokeDashoffset = offset;
  
  if (scores.total >= 80) {
    circleBar.style.stroke = 'var(--color-up)';
  } else if (scores.total >= 60) {
    circleBar.style.stroke = 'var(--color-primary)';
  } else {
    circleBar.style.stroke = 'var(--color-warning)';
  }
  
  // Update linear progress bars
  const momentumBar = document.getElementById('score-momentum-bar');
  const volumeBar = document.getElementById('score-volume-bar');
  const strengthBar = document.getElementById('score-strength-bar');
  const newsBar = document.getElementById('score-news-bar');
  
  document.getElementById('score-momentum-val').innerText = `${scores.momentum} / 40`;
  document.getElementById('score-volume-val').innerText = `${scores.volume} / 30`;
  document.getElementById('score-strength-val').innerText = `${scores.strength} / 20`;
  document.getElementById('score-news-val').innerText = `${scores.news} / 10`;
  
  momentumBar.style.width = `${(scores.momentum / 40) * 100}%`;
  volumeBar.style.width = `${(scores.volume / 30) * 100}%`;
  strengthBar.style.width = `${(scores.strength / 20) * 100}%`;
  newsBar.style.width = `${(scores.news / 10) * 100}%`;
}

function renderNews(articles) {
  const list = document.getElementById('stock-news-list');
  list.innerHTML = '';
  
  if (!articles || articles.length === 0) {
    list.innerHTML = '<li>관련 실시간 뉴스가 없습니다.</li>';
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

function renderWatchlist() {
  const container = document.getElementById('watchlist-grid');
  const badge = document.getElementById('watchlist-count-badge');
  container.innerHTML = '';
  
  badge.innerText = `${watchlist.length}개 등록됨`;
  
  if (watchlist.length === 0) {
    container.innerHTML = `
      <div class="empty-watchlist">
        <p>등록된 관심종목이 없습니다. 별표 아이콘을 클릭하여 관심종목을 등록해 보세요.</p>
      </div>
    `;
    return;
  }
  
  watchlist.forEach(symbol => {
    const stock = stocksList.find(s => s.symbol === symbol);
    if (!stock) return;
    
    const div = document.createElement('div');
    div.className = 'watchlist-item';
    div.addEventListener('click', () => {
      selectStock(symbol);
      if (window.innerWidth <= 768) {
        switchMobileTab('tab-analysis');
      }
    });
    
    const changeSign = stock.dailyChange > 0 ? '+' : '';
    const changeClass = stock.dailyChange > 0 ? 'text-up' : (stock.dailyChange < 0 ? 'text-down' : '');
    
    div.innerHTML = `
      <div class="watchlist-item-left">
        <span class="wl-name">${stock.name}</span>
        <span class="wl-price">${stock.currentPrice.toLocaleString()}원</span>
      </div>
      <span class="wl-change ${changeClass}">${changeSign}${stock.dailyChange}%</span>
    `;
    container.appendChild(div);
  });
}

function updateMarketTrendSummary() {
  let upCount = 0;
  let downCount = 0;
  
  stocksList.forEach(s => {
    if (s.dailyChange > 0) upCount++;
    else if (s.dailyChange < 0) downCount++;
  });
  
  document.getElementById('market-up-count').innerText = upCount;
  document.getElementById('market-down-count').innerText = downCount;
  
  const total = upCount + downCount;
  if (total > 0) {
    const upPct = (upCount / total) * 100;
    const downPct = (downCount / total) * 100;
    
    document.getElementById('market-up-bar').style.width = `${upPct}%`;
    document.getElementById('market-down-bar').style.width = `${downPct}%`;
  }
}

function highlightSelectedRow(symbol) {
  const rows = document.querySelectorAll('#stock-radar-table tbody tr');
  rows.forEach(row => {
    if (row.getAttribute('data-symbol') === symbol) {
      row.classList.add('active-row');
    } else {
      row.classList.remove('active-row');
    }
  });
}

// --- Watchlist Functions ---
function toggleWatchlist() {
  if (!selectedStock) return;
  
  const symbol = selectedStock.symbol;
  const index = watchlist.indexOf(symbol);
  
  if (index > -1) {
    watchlist.splice(index, 1);
    showToast('관심종목 해제', `${selectedStock.name}이 관심종목에서 삭제되었습니다.`, 'info');
  } else {
    watchlist.push(symbol);
    showToast('관심종목 등록', `${selectedStock.name}이 관심종목에 추가되었습니다.`, 'info');
  }
  
  localStorage.setItem('radar_watchlist', JSON.stringify(watchlist));
  
  renderWatchlist();
  bindSummaryCards();
  
  const starBtn = document.getElementById('btn-watchlist-toggle');
  if (watchlist.includes(symbol)) {
    starBtn.classList.add('active');
  } else {
    starBtn.classList.remove('active');
  }
  
  // If active radar tab is watchlist, re-render the table
  if (activeRadarTab === 'watchlist') {
    renderRadarTable();
  }
}

// --- HTML5 Canvas Interactive Chart Drawer ---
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
    const paddingBottom = 25;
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
  
  const closes = chartHistory.map(h => h.close);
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
  
  // 1. Draw Grid lines
  ctx.strokeStyle = '#202b3d';
  ctx.lineWidth = 1;
  const gridLines = 4;
  ctx.fillStyle = '#64748b';
  ctx.font = '9px Outfit';
  ctx.textAlign = 'left';
  
  for (let i = 0; i <= gridLines; i++) {
    const val = scaleMinY + (scaleRangeY / gridLines) * i;
    const y = getY(val);
    ctx.beginPath();
    ctx.moveTo(paddingLeft, y);
    ctx.lineTo(paddingLeft + chartWidth, y);
    ctx.stroke();
    ctx.fillText(Math.round(val).toLocaleString(), paddingLeft + chartWidth + 5, y + 3);
  }
  
  // 2. Draw SMA lines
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
  
  // 3. Draw Candlesticks & Volumes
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
  
  // 4. Date Labels
  ctx.fillStyle = '#64748b';
  ctx.textAlign = 'center';
  const labelInterval = Math.ceil(chartHistory.length / 5);
  chartHistory.forEach((day, index) => {
    if (index % labelInterval === 0 || index === chartHistory.length - 1) {
      const x = getX(index);
      const y = paddingTop + chartHeight + 15;
      const dateParts = day.date.split('-');
      ctx.fillText(`${dateParts[1]}/${dateParts[2]}`, x, y);
    }
  });

  // 5. Crosshair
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
  
  const tooltipWidth = tooltip.offsetWidth;
  const tooltipHeight = tooltip.offsetHeight;
  let left = clientX + 15;
  let top = clientY - tooltipHeight - 10;
  
  if (left + tooltipWidth > window.innerWidth) left = clientX - tooltipWidth - 15;
  if (top < 0) top = clientY + 15;
  
  tooltip.style.left = `${left}px`;
  tooltip.style.top = `${top}px`;
}

function hideChartTooltip() {
  const tooltip = document.getElementById('chart-tooltip');
  if (tooltip) tooltip.classList.add('hidden');
}

// --- Real-time Stock Price Simulation & Alerts ---
function startSimulation() {
  // 1. Simulating Market Indices ticks (every 4 seconds)
  setInterval(() => {
    const indices = ['kospi', 'kosdaq', 'nasdaq'];
    indices.forEach(idx => {
      const changePercent = (Math.random() - 0.5) * 0.05;
      mockIndices[idx].value += mockIndices[idx].value * changePercent;
      mockIndices[idx].change += changePercent * 100;
      
      const el = document.getElementById(`index-${idx}`);
      if (el) {
        const valEl = el.querySelector('.index-value');
        const chgEl = el.querySelector('.index-change');
        valEl.innerText = mockIndices[idx].value.toFixed(2);
        
        const sign = mockIndices[idx].change > 0 ? '+' : '';
        chgEl.innerText = `${sign}${mockIndices[idx].change.toFixed(2)}%`;
        chgEl.className = 'index-change';
        if (mockIndices[idx].change > 0) chgEl.classList.add('text-up');
        else if (mockIndices[idx].change < 0) chgEl.classList.add('text-down');
      }
    });
  }, 4000);
  
  // 2. Simulating stock price fluctuations (every 5 seconds)
  setInterval(() => {
    if (stocksList.length === 0) return;
    
    const idx1 = Math.floor(Math.random() * stocksList.length);
    const idx2 = Math.floor(Math.random() * stocksList.length);
    
    [idx1, idx2].forEach(idx => {
      const stock = stocksList[idx];
      const percentChange = (Math.random() - 0.48) * 0.003;
      const oldPrice = stock.currentPrice;
      const initialChange = stock.dailyChange;
      
      stock.currentPrice = Math.round(stock.currentPrice * (1 + percentChange));
      stock.dailyChange = parseFloat((stock.dailyChange + percentChange * 100).toFixed(2));
      
      const volumeAdd = Math.floor(Math.random() * 200000);
      stock.latestVolume += volumeAdd;
      stock.volumeIncreaseRate = parseFloat(((stock.latestVolume / stock.avgVolume) * 100).toFixed(1));
      
      if (selectedStock && selectedStock.symbol === stock.symbol) {
        selectedStock.currentPrice = stock.currentPrice;
        selectedStock.dailyChange = stock.dailyChange;
        selectedStock.latestVolume = stock.latestVolume;
        selectedStock.volumeIncreaseRate = stock.volumeIncreaseRate;
        
        if (chartHistory.length > 0) {
          const lastCandle = chartHistory[chartHistory.length - 1];
          lastCandle.close = stock.currentPrice;
          if (stock.currentPrice > lastCandle.high) lastCandle.high = stock.currentPrice;
          if (stock.currentPrice < lastCandle.low) lastCandle.low = stock.currentPrice;
          lastCandle.volume = stock.latestVolume;
        }
        
        updateDetailPriceUI(stock);
        
        const canvas = document.getElementById('stock-canvas-chart');
        const ctx = canvas.getContext('2d');
        drawChart(canvas, ctx);
      }
      
      // Update top summary cards dynamically on ticks
      bindSummaryCards();
      
      // Refresh active table rows dynamically
      const tr = document.querySelector(`#stock-radar-table tbody tr[data-symbol="${stock.symbol}"]`);
      if (tr) {
        const changeSign = stock.dailyChange > 0 ? '+' : '';
        const changeClass = stock.dailyChange > 0 ? 'text-up' : (stock.dailyChange < 0 ? 'text-down' : '');
        
        tr.querySelector('.col-price').innerText = stock.currentPrice.toLocaleString();
        const chgCol = tr.querySelector('.col-change');
        chgCol.className = `col-change ${changeClass}`;
        chgCol.innerText = `${changeSign}${stock.dailyChange}%`;
        
        if (activeRadarTab !== 'danger' && activeRadarTab !== 'watchlist') {
          tr.querySelector('.col-volume').innerText = `${stock.volumeIncreaseRate.toFixed(0)}%`;
        }
      }
      
      if (watchlist.includes(stock.symbol)) {
        renderWatchlist();
        
        // Trigger alerts
        if (Math.abs(stock.dailyChange - initialChange) > 1.0) {
          triggerWatchlistAlert(stock, 'price', `주가 급변동 발생! 현재가 ${stock.currentPrice.toLocaleString()}원 (${stock.dailyChange > 0 ? '+' : ''}${stock.dailyChange}%)`);
        }
        if (stock.volumeIncreaseRate >= 200 && (stock.latestVolume - volumeAdd) / stock.avgVolume < 2.0) {
          triggerWatchlistAlert(stock, 'volume', `거래량 급증 돌파! 20일 평균 대비 ${stock.volumeIncreaseRate.toFixed(0)}% 돌파!`);
        }
        if (stock.currentPrice > stock.high60d && oldPrice <= stock.high60d) {
          triggerWatchlistAlert(stock, 'breakout', `60일 신고가 강력 돌파! 전고점 ${stock.high60d.toLocaleString()}원 상회!`);
        }
      }
    });
  }, 5000);
}

function triggerWatchlistAlert(stock, type, message) {
  if (alertSoundEnabled) {
    const audio = document.getElementById('alert-sound');
    if (audio) {
      audio.currentTime = 0;
      audio.play().catch(e => console.log('Audio playback blocked: ', e.message));
    }
  }
  
  const feed = document.getElementById('alert-feed-list');
  if (feed) {
    const now = new Date();
    const timeStr = `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}:${String(now.getSeconds()).padStart(2, '0')}`;
    const li = document.createElement('li');
    let typeClass = '';
    
    if (type === 'price') typeClass = 'alert-feed-price';
    else if (type === 'volume') typeClass = 'alert-feed-volume';
    else if (type === 'breakout') typeClass = 'alert-feed-breakout';
    
    li.className = typeClass;
    li.innerHTML = `
      <span class="alert-time">${timeStr}</span>
      <span class="alert-msg"><strong>[${stock.name}]</strong> ${message}</span>
    `;
    feed.insertBefore(li, feed.firstChild);
    if (feed.children.length > 25) feed.removeChild(feed.lastChild);
  }
  
  showToast(`[${stock.name}] 알림`, message, 'warning');
  if (Notification.permission === 'granted') {
    new Notification(`AI 주식 레이더 - ${stock.name}`, { body: message });
  }
}

// --- Toast Alerts Builder ---
function showToast(title, message, type = 'info') {
  const container = document.getElementById('toast-container');
  if (!container) return;
  
  const toast = document.createElement('div');
  toast.className = `toast toast-${type}`;
  
  let iconName = 'info';
  if (type === 'success') iconName = 'check-circle';
  else if (type === 'warning') iconName = 'alert-triangle';
  
  toast.innerHTML = `
    <i data-lucide="${iconName}" class="toast-icon"></i>
    <div class="toast-content">
      <div class="toast-title">${title}</div>
      <div class="toast-message">${message}</div>
    </div>
  `;
  container.appendChild(toast);
  lucide.createIcons();
  
  setTimeout(() => toast.remove(), 5000);
}

// --- Event Listeners Setup ---
function setupEventListeners() {
  document.getElementById('btn-refresh').addEventListener('click', triggerManualRefresh);
  
  // Tab Event Listeners (4 categories)
  const tabButtons = {
    'top10': document.getElementById('tab-btn-top10'),
    'danger': document.getElementById('tab-btn-danger'),
    'watchlist': document.getElementById('tab-btn-watchlist'),
    'all': document.getElementById('tab-btn-all')
  };
  
  Object.keys(tabButtons).forEach(tabKey => {
    const btn = tabButtons[tabKey];
    if (btn) {
      btn.addEventListener('click', () => {
        activeRadarTab = tabKey;
        
        // Toggle active button styling
        Object.keys(tabButtons).forEach(k => {
          tabButtons[k].classList.remove('active');
        });
        btn.classList.add('active');
        
        // Re-render radar table
        renderRadarTable();
      });
    }
  });

  // Top summary cards click handlers
  document.getElementById('card-ai-pick').addEventListener('click', () => {
    if (stocksList.length === 0) return;
    const aiPick = [...stocksList].sort((a, b) => b.scores.total - a.scores.total)[0];
    selectStock(aiPick.symbol);
  });
  
  document.getElementById('card-vol-explode').addEventListener('click', () => {
    if (stocksList.length === 0) return;
    const volExplode = [...stocksList].sort((a, b) => b.volumeIncreaseRate - a.volumeIncreaseRate)[0];
    selectStock(volExplode.symbol);
  });

  document.getElementById('card-breakout').addEventListener('click', () => {
    if (stocksList.length === 0) return;
    const breakout = [...stocksList].sort((a, b) => b.breakoutPct - a.breakoutPct)[0];
    selectStock(breakout.symbol);
  });

  document.getElementById('card-danger').addEventListener('click', () => {
    if (stocksList.length === 0) return;
    const dangerStock = [...stocksList].sort((a, b) => b.dangerScore - a.dangerScore)[0];
    selectStock(dangerStock.symbol);
  });

  document.getElementById('card-watchlist-summary').addEventListener('click', () => {
    // Jump directly to watchlist tab
    const wlTabBtn = document.getElementById('tab-btn-watchlist');
    if (wlTabBtn) wlTabBtn.click();
  });
  
  document.getElementById('btn-watchlist-toggle').addEventListener('click', toggleWatchlist);
  
  document.getElementById('btn-sound-toggle').addEventListener('click', () => {
    alertSoundEnabled = !alertSoundEnabled;
    const soundIcon = document.getElementById('sound-icon');
    if (alertSoundEnabled) {
      soundIcon.setAttribute('data-lucide', 'volume-2');
      showToast('알림 설정', '알림 경고음이 활성화되었습니다.', 'info');
    } else {
      soundIcon.setAttribute('data-lucide', 'volume-x');
      showToast('알림 설정', '알림 경고음이 무음 처리되었습니다.', 'info');
    }
    lucide.createIcons();
  });
  
  document.getElementById('btn-request-notif').addEventListener('click', () => {
    if (!('Notification' in window)) {
      showToast('알림 지원 불가', '이 브라우저는 데스크톱 알림을 지원하지 않습니다.', 'warning');
      return;
    }
    if (Notification.permission === 'granted') {
      showToast('알림 기허용', '이미 데스크톱 알림 권한이 허용되어 있습니다.', 'info');
      return;
    }
    Notification.requestPermission().then(permission => {
      if (permission === 'granted') {
        showToast('알림 권한 허용', '관심종목 알림이 백그라운드 팝업으로 수신됩니다.', 'success');
      } else {
        showToast('알림 권한 거절', '알림 수신 권한이 거부되었습니다.', 'warning');
      }
    });
  });

  const mobileTabBtns = document.querySelectorAll('.mobile-tab-btn');
  mobileTabBtns.forEach(btn => {
    btn.addEventListener('click', () => {
      const tabId = btn.getAttribute('data-tab');
      switchMobileTab(tabId);
      mobileTabBtns.forEach(b => b.classList.remove('active'));
      btn.classList.add('active');
    });
  });
  
  window.addEventListener('resize', () => {
    if (selectedStock) initChartCanvas();
  });
}

function switchMobileTab(tabId) {
  const panels = ['tab-radar', 'tab-analysis', 'tab-watchlist'];
  panels.forEach(p => {
    const el = document.getElementById(p);
    if (el) {
      if (p === tabId) {
        el.classList.add('active-mobile-panel');
        el.classList.remove('hidden-mobile');
      } else {
        el.classList.remove('active-mobile-panel');
        el.classList.add('hidden-mobile');
      }
    }
  });
  if (tabId === 'tab-analysis' && selectedStock) {
    setTimeout(() => initChartCanvas(), 100);
  }
}
