// test-news.js
async function testNews() {
  const query = encodeURIComponent('삼성전자 주식');
  const url = `https://news.google.com/rss/search?q=${query}&hl=ko&gl=KR&ceid=KR:ko`;
  
  console.log(`Fetching news from Google News RSS: ${url}...`);
  try {
    const res = await fetch(url, { headers: { 'User-Agent': 'Mozilla/5.0' } });
    if (!res.ok) throw new Error(`HTTP error ${res.status}`);
    const xml = await res.text();
    
    // Parse title tags using regex since we don't have an XML parser installed yet
    const titleRegex = /<title>([^<]+)<\/title>/g;
    const titles = [];
    let match;
    
    // Skip the first title (which is the feed title "삼성전자 주식 - Google 뉴스")
    let isFirst = true;
    while ((match = titleRegex.exec(xml)) !== null && titles.length < 5) {
      if (isFirst) {
        isFirst = false;
        continue;
      }
      titles.push(match[1]);
    }
    
    console.log('--- Top 5 Real-Time Headlines ---');
    titles.forEach((t, i) => console.log(`${i + 1}. ${t}`));
  } catch (error) {
    console.error('Fetch failed:', error);
  }
}

testNews();
