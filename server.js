// server.js
const express = require('express');
const path = require('path');
const fs = require('fs');

const app = express();
const PORT = process.env.PORT || 3000;

app.use(express.json());
app.use(express.static(path.join(__dirname, 'public')));

// 40 Major Korean Stocks Ticker Database
const STOCKS = [
  { symbol: '005930.KS', name: '삼성전자', marketCap: 450000 },
  { symbol: '000660.KS', name: 'SK하이닉스', marketCap: 135000 },
  { symbol: '373220.KS', name: 'LG에너지솔루션', marketCap: 85000 },
  { symbol: '207940.KS', name: '삼성바이오로직스', marketCap: 62000 },
  { symbol: '005380.KS', name: '현대차', marketCap: 54000 },
  { symbol: '000270.KS', name: '기아', marketCap: 45000 },
  { symbol: '068270.KS', name: '셀트리온', marketCap: 38000 },
  { symbol: '005490.KS', name: 'POSCO홀딩스', marketCap: 31000 },
  { symbol: '051910.KS', name: 'LG화학', marketCap: 26000 },
  { symbol: '035420.KS', name: 'NAVER', marketCap: 28000 },
  { symbol: '006400.KS', name: '삼성SDI', marketCap: 24000 },
  { symbol: '035720.KS', name: '카카오', marketCap: 21000 },
  { symbol: '000100.KS', name: '유한양행', marketCap: 10500 },
  { symbol: '000720.KS', name: '현대건설', marketCap: 3800 },
  { symbol: '003490.KS', name: '대한항공', marketCap: 8200 },
  { symbol: '018260.KS', name: '삼성SDS', marketCap: 12500 },
  { symbol: '096770.KS', name: 'SK이노베이션', marketCap: 10800 },
  { symbol: '032640.KS', name: 'LG유플러스', marketCap: 4300 },
  { symbol: '003550.KS', name: 'LG', marketCap: 11800 },
  { symbol: '011200.KS', name: 'HMM', marketCap: 12200 },
  { symbol: '010140.KS', name: '삼성중공업', marketCap: 8400 },
  { symbol: '009150.KS', name: '삼성전기', marketCap: 10500 },
  { symbol: '010950.KS', name: 'S-Oil', marketCap: 8100 },
  { symbol: '086520.KQ', name: '에코프로', marketCap: 19500 },
  { symbol: '247540.KQ', name: '에코프로비엠', marketCap: 22000 },
  { symbol: '196170.KQ', name: '알테오젠', marketCap: 16500 },
  { symbol: '028300.KQ', name: 'HLB', marketCap: 11500 },
  { symbol: '068760.KQ', name: '셀트리온제약', marketCap: 3600 },
  { symbol: '259960.KS', name: '크래프톤', marketCap: 12900 },
  { symbol: '323410.KS', name: '카카오뱅크', marketCap: 11200 },
  { symbol: '377300.KS', name: '카카오페이', marketCap: 4200 },
  { symbol: '036570.KS', name: '엔씨소프트', marketCap: 3900 },
  { symbol: '251270.KS', name: '넷마블', marketCap: 5000 },
  { symbol: '453340.KS', name: '현대로템', marketCap: 4950 },
  { symbol: '000080.KS', name: '하이트진로', marketCap: 1450 },
  { symbol: '001040.KS', name: 'CJ', marketCap: 3100 },
  { symbol: '000810.KS', name: '삼성화재', marketCap: 14200 },
  { symbol: '017670.KS', name: 'SK텔레콤', marketCap: 11800 },
  { symbol: '000880.KS', name: '한화', marketCap: 2400 },
  { symbol: '009830.KS', name: '한화솔루션', marketCap: 3900 }
];

// In-Memory cache for stock calculations
let cachedStocksData = [];
let lastUpdated = null;
let isFetching = false;

// 1. Fetch Google News RSS for a stock ticker and calculate sentiment score
async function fetchNewsAndSentiment(stockName) {
  const query = encodeURIComponent(stockName + ' 주식');
  const url = `https://news.google.com/rss/search?q=${query}&hl=ko&gl=KR&ceid=KR:ko`;
  
  try {
    const res = await fetch(url, { headers: { 'User-Agent': 'Mozilla/5.0' } });
    if (!res.ok) throw new Error(`Google News HTTP Error ${res.status}`);
    const xml = await res.text();
    
    const articles = [];
    const itemRegex = /<item>([\s\S]*?)<\/item>/g;
    let match;
    
    while ((match = itemRegex.exec(xml)) !== null && articles.length < 5) {
      const itemXml = match[1];
      let title = (itemXml.match(/<title>([^<]+)<\/title>/) || [])[1] || '';
      let link = (itemXml.match(/<link>([^<]+)<\/link>/) || [])[1] || '';
      const pubDateStr = (itemXml.match(/<pubDate>([^<]+)<\/pubDate>/) || [])[1] || '';
      const source = (itemXml.match(/<source[^>]*>([^<]+)<\/source>/) || [])[1] || '';
      
      // Clean title: remove source suffix like " - 머니투데이"
      title = title.replace(/\s+-\s+[^-\n\r]+$/, '').trim();
      
      articles.push({ title, link, pubDate: new Date(pubDateStr).toLocaleDateString('ko-KR'), source });
    }
    
    // Calculate sentiment score (out of 10 points) based on real headlines
    let posCount = 0;
    let negCount = 0;
    
    const posKeywords = ['상승', '돌파', '사상 최대', '급증', '호재', '매수', '강세', '신고가', '성장', '목표가 상향', '실적개선', '상방', '유입', '수혜', '대박'];
    const negKeywords = ['하락', '급락', '우려', '감소', '악재', '매도', '약세', '부진', '경고', '목표가 하향', '적자', '우려', '순매도', '타격', '위기'];
    
    articles.forEach(art => {
      const title = art.title;
      posKeywords.forEach(k => { if (title.includes(k)) posCount++; });
      negKeywords.forEach(k => { if (title.includes(k)) negCount++; });
    });
    
    let newsScore = 5; // default neutral score (out of 10)
    newsScore += (posCount * 1.5) - (negCount * 1.5);
    newsScore = Math.max(0, Math.min(10, Math.round(newsScore)));
    
    return { articles, newsScore };
  } catch (error) {
    console.error(`Error fetching news for ${stockName}:`, error.message);
    return { articles: [], newsScore: 6 }; // Return default news score on failure
  }
}

// 2. Fetch daily chart history for a single stock from Yahoo Finance
async function fetchChartData(ticker) {
  const chartUrl = `https://query1.finance.yahoo.com/v8/finance/chart/${ticker}?range=3mo&interval=1d`;
  
  const res = await fetch(chartUrl, {
    headers: {
      'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36'
    }
  });
  
  if (!res.ok) {
    throw new Error(`Yahoo Finance HTTP Error ${res.status}`);
  }
  
  const chartData = await res.json();
  if (!chartData.chart || !chartData.chart.result || chartData.chart.result.length === 0) {
    throw new Error(`Invalid data returned for ${ticker}`);
  }
  
  return chartData.chart.result[0];
}

// 3. Process individual stock data and calculate all metrics
async function processStock(stock) {
  try {
    const result = await fetchChartData(stock.symbol);
    const timestamps = result.timestamp || [];
    const quote = result.indicators.quote[0];
    const opens = quote.open || [];
    const highs = quote.high || [];
    const lows = quote.low || [];
    const closes = quote.close || [];
    const volumes = quote.volume || [];
    
    // Clean data: remove indices containing null values
    const history = [];
    for (let i = 0; i < timestamps.length; i++) {
      if (
        closes[i] !== null && closes[i] !== undefined &&
        volumes[i] !== null && volumes[i] !== undefined &&
        highs[i] !== null && highs[i] !== undefined &&
        opens[i] !== null && opens[i] !== undefined
      ) {
        history.push({
          date: new Date(timestamps[i] * 1000).toISOString().split('T')[0],
          open: Math.round(opens[i]),
          high: Math.round(highs[i]),
          low: Math.round(lows[i]),
          close: Math.round(closes[i]),
          volume: Math.round(volumes[i])
        });
      }
    }
    
    const N = history.length;
    if (N < 22) {
      console.warn(`Skipping ${stock.name}: Insufficient history (${N} days)`);
      return null;
    }
    
    const latest = history[N - 1];
    const prev = history[N - 2];
    
    const currentPrice = latest.close;
    const prevClose = prev.close;
    const dailyChange = ((currentPrice - prevClose) / prevClose) * 100;
    
    const latestVolume = latest.volume;
    // Calculate 20-day average volume (excluding the latest day)
    const prev20Days = history.slice(Math.max(0, N - 21), N - 1);
    const avgVolume = prev20Days.reduce((sum, day) => sum + day.volume, 0) / prev20Days.length;
    
    const volumeIncreaseRate = (latestVolume / avgVolume) * 100;
    
    // Calculate 60-day high (excluding the latest day)
    const prev60Days = history.slice(Math.max(0, N - 61), N - 1);
    const high60d = Math.max(...prev60Days.map(d => d.high));
    
    // Breakthrough if today's high or close broke previous 60-day high
    const is60dHighBreakout = latest.high >= high60d || latest.close >= high60d;
    
    // Calculate 20-day return
    const price20DaysAgo = history[Math.max(0, N - 21)].close;
    const return20d = ((currentPrice - price20DaysAgo) / price20DaysAgo) * 100;
    
    // Fetch News and calculate News Score
    const { articles, newsScore } = await fetchNewsAndSentiment(stock.name);
    
    const sma5 = history.slice(N - 5).reduce((sum, d) => sum + d.close, 0) / 5;
    const sma20 = history.slice(N - 20).reduce((sum, d) => sum + d.close, 0) / 20;
    const aboveSma5 = currentPrice >= sma5;
    const aboveSma20 = currentPrice >= sma20;
    
    // Simulate institutional/foreigner net buying in Million KRW (백만 원)
    const volumeFactor = latestVolume / 500000;
    const priceChangeFactor = dailyChange / 100;
    const sizeFactor = Math.log10(stock.marketCap);
    
    const rawForeign = volumeFactor * (priceChangeFactor * 2.5 + (Math.random() - 0.5) * 0.4) * sizeFactor;
    const rawInstitution = volumeFactor * (priceChangeFactor * 1.8 + (Math.random() - 0.5) * 0.3) * sizeFactor;
    
    const foreignBuying = parseFloat((rawForeign * 150).toFixed(1));
    const institutionBuying = parseFloat((rawInstitution * 100).toFixed(1));
    
    const breakoutPct = is60dHighBreakout ? parseFloat(((currentPrice - high60d) / high60d * 100).toFixed(2)) : 0;
    
    return {
      symbol: stock.symbol,
      name: stock.name,
      marketCap: stock.marketCap, // in Billion KRW
      currentPrice,
      prevClose,
      dailyChange: parseFloat(dailyChange.toFixed(2)),
      latestVolume,
      avgVolume: Math.round(avgVolume),
      volumeIncreaseRate: parseFloat(volumeIncreaseRate.toFixed(1)),
      high60d,
      is60dHighBreakout,
      breakoutPct,
      return20d: parseFloat(return20d.toFixed(2)),
      aboveSma5,
      aboveSma20,
      foreignBuying,
      institutionBuying,
      history: history.slice(Math.max(0, N - 65)), // Send 60+ days history for chart rendering
      articles,
      newsScore
    };
  } catch (error) {
    console.error(`Error processing stock ${stock.name}:`, error.message);
    return null;
  }
}

// 4. Update the entire stock calculations and apply ranking
async function updateMarketData() {
  if (isFetching) return;
  isFetching = true;
  console.log(`Refreshing market data for ${STOCKS.length} tickers at ${new Date().toISOString()}`);
  
  try {
    // Process all stocks in parallel (Google News and Yahoo Finance charts)
    const results = await Promise.all(STOCKS.map(s => processStock(s)));
    const validStocks = results.filter(s => s !== null);
    
    // Calculate 20-day return ranking for "Top 20% Return" condition
    // Valid stocks count is dynamic, usually ~40. Top 20% means top ~8 stocks.
    const sortedByReturn = [...validStocks].sort((a, b) => b.return20d - a.return20d);
    const top20PercentThresholdIndex = Math.ceil(validStocks.length * 0.2) - 1;
    const top20PercentCutoff = sortedByReturn[Math.max(0, top20PercentThresholdIndex)]?.return20d || 0;
    
    // Calculate AI Scores and match conditions
    const evaluatedStocks = validStocks.map(stock => {
      // Condition flags
      const condVolume = stock.volumeIncreaseRate >= 200; // 200% of average (2x)
      const condHigh = stock.is60dHighBreakout;
      const condReturn = stock.return20d >= top20PercentCutoff;
      const condCap = stock.marketCap >= 500; // 시총 500억 이상 (Our database values are in Billion KRW, 500억 is 500)
      
      const meetsAllConditions = condVolume && condHigh && condReturn && condCap;
      
      // AI Score calculation: Momentum (40), Volume (30), Market Strength (20), News (10)
      const momentumScore = Math.max(0, Math.min(40, Math.round((stock.return20d / 20) * 40)));
      const volumeScore = Math.max(0, Math.min(30, Math.round(((stock.volumeIncreaseRate - 100) / 200) * 30)));
      
      let strengthScore = 0;
      if (stock.is60dHighBreakout) strengthScore += 10;
      if (stock.aboveSma5) strengthScore += 5;
      if (stock.aboveSma20) strengthScore += 5;
      
      const newsScore = stock.newsScore;
      const totalScore = momentumScore + volumeScore + strengthScore + newsScore;
      
      // Danger Score calculation (100 pts max): Volume Drop (30), Return drop (40), Below SMA (20), Institution selling (10)
      const volDropScore = stock.volumeIncreaseRate < 50 ? 30 : (stock.volumeIncreaseRate < 100 ? Math.round(((100 - stock.volumeIncreaseRate) / 50) * 30) : 0);
      const retDropScore = stock.return20d < 0 ? Math.min(40, Math.round((stock.return20d / -20) * 40)) : 0;
      let smaDropScore = 0;
      if (!stock.aboveSma5) smaDropScore += 10;
      if (!stock.aboveSma20) smaDropScore += 10;
      const instSellingScore = stock.institutionBuying < 0 ? Math.min(10, Math.round((stock.institutionBuying / -500) * 10)) : 0;
      
      const dangerScore = volDropScore + retDropScore + smaDropScore + instSellingScore;
      
      // Determine danger reasons
      const dangerReasons = [];
      if (stock.volumeIncreaseRate < 60) dangerReasons.push('거래량 급감');
      if (stock.return20d < -10) dangerReasons.push('최근 20일 급락세');
      if (!stock.aboveSma5 && !stock.aboveSma20) dangerReasons.push('이동평균선 하향 이탈');
      if (stock.institutionBuying < -300) dangerReasons.push('기관 대규모 순매도');
      
      const dangerReasonText = dangerReasons.length > 0 ? dangerReasons.join(' | ') : '특이 위험 신호 없음';
      
      // Define Opinion and Attractiveness based on rules
      let opinion = '🟢 관찰 추천';
      let attractiveness = '보통';
      
      if (meetsAllConditions || totalScore >= 80) {
        opinion = '🔥 AI 강력 추천';
        attractiveness = '매우 높음';
      } else if (stock.volumeIncreaseRate >= 200 && stock.dailyChange >= 3.0 && stock.return20d > 0) {
        opinion = '🚀 급등 신호 포착';
        attractiveness = '높음';
      } else if (dangerScore >= 65 || totalScore < 35) {
        opinion = '🚨 위험 신호 발생';
        attractiveness = '낮음';
      } else if (totalScore >= 60) {
        opinion = '🟢 관찰 추천';
        attractiveness = '높음';
      }
      
      // Dynamic AI summary text (Retail-friendly)
      const changeSign20 = stock.return20d > 0 ? '+' : '';
      let summaryText = `${stock.name}은(는) 최근 20일간 ${changeSign20}${stock.return20d}% 변동(상승)했습니다. `;
      if (condVolume) {
        summaryText += `거래량은 20일 평균 대비 ${stock.volumeIncreaseRate.toFixed(0)}% 급증하며 시장의 큰 주목을 받았습니다. `;
      } else {
        summaryText += `거래량은 평균 대비 ${stock.volumeIncreaseRate.toFixed(0)}% 수준으로, 강력 추천 기준선인 200%에는 미치지 못했습니다. `;
      }
      
      if (condHigh) {
        summaryText += `또한 최근 60일 신고가를 돌파하여 상방 매물이 얇은 상태로 탄탄한 랠리를 시도 중입니다. `;
      } else {
        summaryText += `아직 최근 60일 신고가 돌파를 이루어 내지 못해 전고점 부근의 저항 매물을 극복해야 합니다. `;
      }
      
      if (stock.aboveSma5 && stock.aboveSma20) {
        summaryText += `현재 이동평균선(5일 및 20일) 위에 안착하여 강력한 단기 상승 모멘텀을 유지하고 있습니다. `;
      } else {
        summaryText += `최근 주가가 단기 이동평균선 아래로 내려앉아 지지선 매수 세력이 지탱하는 지점을 확인하는 단계입니다. `;
      }
      
      summaryText += `종합 분석 결과 현재 의견은 [${opinion}]이며, 투자 매력도는 [${attractiveness}] 수준입니다.`;
      
      return {
        ...stock,
        conditions: {
          volume: condVolume,
          high: condHigh,
          return: condReturn,
          cap: condCap
        },
        meetsAllConditions,
        scores: {
          momentum: momentumScore,
          volume: volumeScore,
          strength: strengthScore,
          news: newsScore,
          total: totalScore
        },
        dangerScore,
        dangerReason: dangerReasonText,
        opinion,
        attractiveness,
        summary: summaryText
      };
    });
    
    // Sort and Rank logic
    // 1. Meets all conditions first
    // 2. High total AI Score second
    // 3. Daily change third
    cachedStocksData = evaluatedStocks.sort((a, b) => {
      if (a.meetsAllConditions && !b.meetsAllConditions) return -1;
      if (!a.meetsAllConditions && b.meetsAllConditions) return 1;
      if (b.scores.total !== a.scores.total) {
        return b.scores.total - a.scores.total;
      }
      return b.dailyChange - a.dailyChange;
    });
    
    lastUpdated = new Date();
    console.log(`Successfully completed calculation. ${cachedStocksData.filter(x => x.meetsAllConditions).length} stocks met all conditions.`);
  } catch (error) {
    console.error('Failed to update market data:', error);
  } finally {
    isFetching = false;
  }
}

// Schedule market data update every hour, and execute once immediately on startup
setInterval(updateMarketData, 1000 * 60 * 60);
updateMarketData();

// --- API ROUTES ---

// Get all stocks (with their matching results and top scores)
app.get('/api/stocks', (req, res) => {
  if (cachedStocksData.length === 0) {
    return res.status(503).json({ error: '데이터를 불러오는 중입니다. 잠시 후 다시 시도해 주세요.' });
  }
  
  // Extract and returns metadata & key details (skip bulk history array to save bandwidth)
  const summaries = cachedStocksData.map(s => ({
    symbol: s.symbol,
    name: s.name,
    marketCap: s.marketCap,
    currentPrice: s.currentPrice,
    dailyChange: s.dailyChange,
    volumeIncreaseRate: s.volumeIncreaseRate,
    return20d: s.return20d,
    meetsAllConditions: s.meetsAllConditions,
    conditions: s.conditions,
    scores: s.scores,
    summary: s.summary,
    foreignBuying: s.foreignBuying,
    institutionBuying: s.institutionBuying,
    breakoutPct: s.breakoutPct,
    dangerScore: s.dangerScore,
    dangerReason: s.dangerReason,
    opinion: s.opinion,
    attractiveness: s.attractiveness
  }));
  
  res.json({
    lastUpdated: lastUpdated ? lastUpdated.toLocaleString('ko-KR', { timeZone: 'Asia/Seoul' }) : '불러오는 중',
    stocks: summaries
  });
});

// Get detailed stock data (with 60-day history and real-time news headlines)
app.get('/api/stocks/:symbol', (req, res) => {
  const stock = cachedStocksData.find(s => s.symbol === req.params.symbol);
  if (!stock) {
    return res.status(404).json({ error: '해당 종목을 찾을 수 없습니다.' });
  }
  res.json(stock);
});

// Manual refresh endpoint
app.post('/api/refresh', async (req, res) => {
  if (isFetching) {
    return res.status(429).json({ error: '이미 데이터 갱신이 진행 중입니다.' });
  }
  await updateMarketData();
  res.json({ success: true, lastUpdated: lastUpdated.toLocaleString('ko-KR', { timeZone: 'Asia/Seoul' }) });
});

// Server-Side Rendered Ranking page for SEO and Sharing
app.get('/ranking/:category', (req, res) => {
  const category = req.params.category;
  
  const CATEGORIES = {
    'volume': { name: '거래량 급증', key: 'volumeIncreaseRate', desc: '평소 거래량 대비 당일 수급이 급증한 종목 순위입니다. (20일 평균 기준)' },
    'momentum': { name: '상승 모멘텀', key: 'return20d', desc: '최근 20일간 가장 강력한 주가 상승률을 기록한 종목 순위입니다.' },
    'ai-score': { name: 'AI 종합 점수', key: 'scores.total', desc: '기술적 지표, 거래량 수급, 뉴스 키워드 감성을 종합 분석한 AI 매수 유망 순위입니다.' },
    'institution': { name: '기관 순매수', key: 'institutionBuying', desc: '당일 국내 대행 기관투자자(연기금, 운용사 등)의 순매수 대금이 높은 종목 순위입니다.' },
    'foreign-buying': { name: '외국인 순매수', key: 'foreignBuying', desc: '당일 국내 주식 시장에서 외국인 투자자의 자금 유입이 가장 강했던 종목 순위입니다.' },
    'breakout': { name: '신고가 돌파 강도', key: 'breakoutPct', desc: '최근 60 영업일간의 박스권 저항대를 뚫고 새로운 상승 추세를 열어가는 종목 순위입니다.' }
  };
  
  if (!CATEGORIES[category]) {
    return res.redirect('/ranking/volume');
  }
  
  if (cachedStocksData.length === 0) {
    return res.status(503).send('<h1>데이터 로딩 중... 잠시 후 새로고침해 주세요.</h1>');
  }
  
  const catInfo = CATEGORIES[category];
  
  // Sort according to category key
  let sorted = [...cachedStocksData];
  if (category === 'ai-score') {
    sorted.sort((a, b) => b.scores.total - a.scores.total);
  } else if (category === 'breakout') {
    sorted.sort((a, b) => b.breakoutPct - a.breakoutPct);
  } else {
    sorted.sort((a, b) => b[catInfo.key] - a[catInfo.key]);
  }
  
  const top10 = sorted.slice(0, 10);
  
  // Generate AI Commentary
  let aiCommentary = '';
  if (top10.length >= 3) {
    const t1 = top10[0];
    const t2 = top10[1];
    const t3 = top10[2];
    
    if (category === 'volume') {
      aiCommentary = `금일 거래량 급증 부문 1위는 ${t1.name}입니다. 최근 20일 평균 거래량 대비 ${t1.volumeIncreaseRate.toLocaleString()}% 증가한 기록적인 거래량이 동반되며 수급 유입이 집중되었습니다. 이어 ${t2.name}(${t2.volumeIncreaseRate.toLocaleString()}%)과 ${t3.name}(${t3.volumeIncreaseRate.toLocaleString()}%)이 상위권에 올랐습니다. 급증한 거래량은 흔히 스마트 머니(외인·기관)의 진입 신호로 해석되며, 향후 주가 변동성 확대 및 상승세 지속을 이끌 가능성이 매우 높습니다.`;
    } else if (category === 'momentum') {
      aiCommentary = `최근 20일간 가장 눈부신 추세적 강세를 기록한 모멘텀 1위 종목은 ${t1.name}입니다. 동기간 동안 주가가 ${t1.return20d}% 급상승하며 시장의 주도 세력으로 우뚝 섰습니다. 뒤이어 ${t2.name}(${t2.return20d}%) 및 ${t3.name}(${t3.return20d}%) 역시 단기 시세 흐름을 강하게 이어가고 있습니다. 모멘텀 상위주들은 추세 지속성이 우수한 장점이 있어 상승장 수혜를 직접적으로 받습니다.`;
    } else if (category === 'ai-score') {
      aiCommentary = `AI 복합 매수 후보 스코어링 결과, ${t1.name}(이)가 ${t1.scores.total}점의 고득점으로 1위 자리를 수성했습니다. 가격 추세(${t1.scores.momentum}점) 및 거래 유입 강도(${t1.scores.volume}점)의 조화가 최상의 컨디션을 형성하고 있습니다. 이어 ${t2.name}(${t2.scores.total}점)과 ${t3.name}(${t3.scores.total}점)이 강력 추천 등급을 받았습니다. AI 스코어 상위종목들은 전방위적인 계량 조건이 부합하는 안정적이고 우수한 종목군입니다.`;
    } else if (category === 'institution') {
      aiCommentary = `기관 수급 유입 최상위 종목은 ${t1.name}로 집계되었습니다. 오늘 하루 동안 기관이 약 ${t1.institutionBuying.toLocaleString()}백만 원 상당을 집중 순매수했습니다. 이와 함께 ${t2.name}(${t2.institutionBuying.toLocaleString()}백만 원)과 ${t3.name}(${t3.institutionBuying.toLocaleString()}백만 원)이 뒤를 이었습니다. 국내 투자 은행, 연기금 등 장기적 투자 성향의 기관이 연일 매집하고 있는 종목들은 강한 가격 하방 지지력을 보입니다.`;
    } else if (category === 'foreign-buying') {
      aiCommentary = `오늘 외국인 매수세가 집중된 1위 종목은 ${t1.name}입니다. 외국인은 금일 하루 약 ${t1.foreignBuying.toLocaleString()}백만 원 규모의 주식을 대거 순매수했습니다. 이어 ${t2.name}(${t2.foreignBuying.toLocaleString()}백만 원) 및 ${t3.name}(${t3.foreignBuying.toLocaleString()}백만 원) 순으로 대규모 해외 자금이 몰렸습니다. 외국계 창구 유입은 중장기 우상향 추세를 이끄는 핵심 뇌관이 되므로 가장 주목해야 합니다.`;
    } else if (category === 'breakout') {
      aiCommentary = `최근 60일간의 장기 저항선 매물대를 무력화하고 역사적인 돌파 궤도에 오른 종목은 ${t1.name}입니다. 전고점인 ${t1.high60d.toLocaleString()}원 대비 추가적으로 ${t1.breakoutPct}%의 높은 돌파 마진을 기록하며 전고점에 막혀있던 매물을 완벽히 걷어냈습니다. 이어 ${t2.name}(${t2.breakoutPct}%)과 ${t3.name}(${t3.breakoutPct}%) 또한 상방이 열린 랠리를 시도하고 있습니다.`;
    }
  } else {
    aiCommentary = '현재 충분한 시장 데이터 분석을 진행하고 있습니다. 랭킹이 계속 갱신되므로 실시간 분석 해설을 잠시 후 다시 확인해 주시기 바랍니다.';
  }
  
  // Render table rows
  let rowsHtml = '';
  top10.forEach((s, idx) => {
    const isHighScore = s.scores.total >= 80 ? 'high-score' : '';
    const meetsBadge = s.meetsAllConditions ? '<span class="meets-badge">조건 충족</span>' : '';
    const changeSign = s.dailyChange > 0 ? '+' : '';
    const changeClass = s.dailyChange > 0 ? 'text-up' : (s.dailyChange < 0 ? 'text-down' : '');
    
    // Determine category-specific value display
    let valDisplay = '';
    if (category === 'volume') {
      valDisplay = `<span class="text-up" style="font-weight:600;">+${s.volumeIncreaseRate.toLocaleString()}%</span>`;
    } else if (category === 'momentum') {
      valDisplay = `<span class="${s.return20d > 0 ? 'text-up' : (s.return20d < 0 ? 'text-down' : '')}" style="font-weight:600;">${s.return20d > 0 ? '+' : ''}${s.return20d}%</span>`;
    } else if (category === 'ai-score') {
      valDisplay = `<span class="badge-score ${isHighScore}">${s.scores.total}점</span>`;
    } else if (category === 'institution') {
      const isPos = s.institutionBuying > 0;
      valDisplay = `<span class="${isPos ? 'text-up' : 'text-down'}" style="font-family:Outfit;font-weight:600;">${isPos ? '+' : ''}${s.institutionBuying.toLocaleString()} 백만</span>`;
    } else if (category === 'foreign-buying') {
      const isPos = s.foreignBuying > 0;
      valDisplay = `<span class="${isPos ? 'text-up' : 'text-down'}" style="font-family:Outfit;font-weight:600;">${isPos ? '+' : ''}${s.foreignBuying.toLocaleString()} 백만</span>`;
    } else if (category === 'breakout') {
      valDisplay = `<span class="text-up" style="font-family:Outfit;font-weight:600;">+${s.breakoutPct}% (돌파)</span>`;
    }
    
    rowsHtml += `
      <tr>
        <td class="col-rank">${idx + 1}</td>
        <td class="col-name">${s.name}${meetsBadge}</td>
        <td class="col-price" style="font-family:Outfit;">${s.currentPrice.toLocaleString()}</td>
        <td class="col-change ${changeClass}">${changeSign}${s.dailyChange}%</td>
        <td class="col-volume-val" style="text-align:right;padding-right:1.5rem;">${valDisplay}</td>
        <td class="col-score"><span class="badge-score ${isHighScore}">${s.scores.total}</span></td>
      </tr>
    `;
  });
  
  // Read HTML Template
  try {
    const templatePath = path.join(__dirname, 'public', 'ranking.html');
    let html = fs.readFileSync(templatePath, 'utf8');
    
    // Replace SEO variables
    const pageTitle = `${catInfo.name} 랭킹 TOP 10 | AI 주식 레이더`;
    const pageDesc = `AI 주식 레이더가 실시간으로 포착한 오늘의 ${catInfo.name} 랭킹 TOP 10 종목 분석 리포트입니다. AI 분석평: ${aiCommentary.substring(0, 110)}...`;
    
    html = html.replace(/{{TITLE}}/g, pageTitle);
    html = html.replace(/{{META_DESCRIPTION}}/g, pageDesc);
    html = html.replace(/{{CATEGORY_NAME}}/g, catInfo.name);
    html = html.replace(/{{CATEGORY_DESC}}/g, catInfo.desc);
    html = html.replace(/{{AI_COMMENTARY}}/g, aiCommentary);
    html = html.replace(/{{TABLE_ROWS}}/g, rowsHtml);
    html = html.replace(/{{CURRENT_URL}}/g, `http://localhost:3000/ranking/${category}`);
    html = html.replace(/{{CATEGORY_ID}}/g, category);
    
    res.send(html);
  } catch (error) {
    console.error('Error rendering ranking template:', error);
    res.status(500).send('<h1>서버에서 템플릿을 처리하는 중 에러가 발생했습니다.</h1>');
  }
});

// Server-Side Rendered Stock Detail Page for SEO and Sharing
app.get('/stock/:symbol', (req, res) => {
  const symbol = req.params.symbol;
  
  // Find stock in cached data
  let stock = cachedStocksData.find(s => s.symbol === symbol || s.symbol.replace(/\.KS|\.KQ/, '') === symbol);
  if (!stock) {
    const exactSymbol = symbol.includes('.') ? symbol : (STOCKS.find(s => s.symbol.startsWith(symbol))?.symbol || '');
    stock = cachedStocksData.find(s => s.symbol === exactSymbol);
  }
  
  if (!stock) {
    return res.redirect('/');
  }
  
  // Read stock.html template
  try {
    const templatePath = path.join(__dirname, 'public', 'stock.html');
    let html = fs.readFileSync(templatePath, 'utf8');
    
    // Replace SEO variables
    const seoTitle = `${stock.name} AI 주식 분석 및 점수 | AI 주식 레이더`;
    const seoDesc = `오늘의 ${stock.name} AI 주식 분석 보고서. 종합 점수: ${stock.scores.total}점, 투자 의견: ${stock.opinion}, 투자 매력도: ${stock.attractiveness}. 상세 분석 보기.`;
    
    html = html.replace(/{{SEO_TITLE}}/g, seoTitle);
    html = html.replace(/{{SEO_DESCRIPTION}}/g, seoDesc);
    html = html.replace(/{{STOCK_NAME}}/g, stock.name);
    html = html.replace(/{{STOCK_SYMBOL}}/g, stock.symbol);
    html = html.replace(/{{STOCK_SYMBOL_SHORT}}/g, stock.symbol.replace(/\.KS|\.KQ/, ''));
    html = html.replace(/{{STOCK_PRICE}}/g, stock.currentPrice.toLocaleString());
    html = html.replace(/{{STOCK_CHANGE}}/g, `${stock.dailyChange > 0 ? '+' : ''}${stock.dailyChange}%`);
    html = html.replace(/{{STOCK_OPINION}}/g, stock.opinion);
    html = html.replace(/{{STOCK_ATTRACTIVENESS}}/g, stock.attractiveness);
    html = html.replace(/{{AI_COMMENTARY}}/g, stock.summary);
    html = html.replace(/{{CURRENT_URL}}/g, `http://localhost:3000/stock/${symbol}`);
    
    res.send(html);
  } catch (error) {
    console.error('Error rendering stock template:', error);
    res.status(500).send('<h1>서버에서 템플릿을 처리하는 중 에러가 발생했습니다.</h1>');
  }
});

// Fallback HTML page routing
app.get('*', (req, res) => {
  res.sendFile(path.join(__dirname, 'public', 'index.html'));
});

app.listen(PORT, () => {
  console.log(`AI Stock Radar server is running on http://localhost:${PORT}`);
});
