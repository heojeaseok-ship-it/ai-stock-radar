// test-fetch.js
const ticker = '005930.KS'; // Samsung Electronics

async function testFetch() {
  console.log(`Fetching 3-month chart for ${ticker}...`);
  try {
    const chartUrl = `https://query1.finance.yahoo.com/v8/finance/chart/${ticker}?range=3mo&interval=1d`;
    const chartRes = await fetch(chartUrl, { headers: { 'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36' } });
    if (!chartRes.ok) throw new Error(`HTTP error ${chartRes.status}`);
    const chartData = await chartRes.json();
    const result = chartData.chart.result[0];
    const timestamps = result.timestamp;
    const closes = result.indicators.quote[0].close;
    const volumes = result.indicators.quote[0].volume;

    console.log('--- Chart Info ---');
    console.log(`Symbol: ${result.meta.symbol}`);
    console.log(`Currency: ${result.meta.currency}`);
    console.log(`Total trading days returned: ${timestamps.length}`);
    console.log(`Latest day Close: ${closes[closes.length - 1]} KRW`);
    console.log(`Latest day Volume: ${volumes[volumes.length - 1]}`);
    console.log(`First day Close: ${closes[0]} KRW`);
  } catch (error) {
    console.error('Fetch failed:', error);
  }
}

testFetch();
