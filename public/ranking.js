// ranking.js

document.addEventListener('DOMContentLoaded', () => {
  // 1. Initialize Lucide Icons
  if (window.lucide) {
    lucide.createIcons();
  }
  
  // 2. Highlight Active Category Navigation button
  const currentCategory = document.getElementById('current-category-id').innerText.trim();
  const activeBtn = document.getElementById(`nav-${currentCategory}`);
  if (activeBtn) {
    activeBtn.classList.add('active');
  }
  
  // 3. Setup Share Button Event Listeners
  setupShareListeners();
});

function setupShareListeners() {
  const title = document.title;
  const url = window.location.href;
  const desc = document.querySelector('meta[name="description"]')?.content || 'AI 주식 레이더 실시간 랭킹 결과';

  // A. URL Copy Link
  const copyBtn = document.getElementById('btn-share-link');
  if (copyBtn) {
    copyBtn.addEventListener('click', () => {
      navigator.clipboard.writeText(url)
        .then(() => {
          showToast('링크 복사 완료', '클립보드에 주소가 복사되었습니다. 원하는 곳에 붙여넣기 하세요.', 'success');
        })
        .catch(err => {
          console.error('Copy failed:', err);
          showToast('복사 실패', '수동으로 주소창의 링크를 복사해 주세요.', 'warning');
        });
    });
  }

  // B. Twitter/X Share
  const twitterBtn = document.getElementById('btn-share-twitter');
  if (twitterBtn) {
    twitterBtn.addEventListener('click', () => {
      const shareText = encodeURIComponent(`${title}\n- ${desc}\n`);
      const shareUrl = encodeURIComponent(url);
      const twitterUrl = `https://twitter.com/intent/tweet?text=${shareText}&url=${shareUrl}`;
      window.open(twitterUrl, '_blank', 'width=550,height=420');
    });
  }

  // C. KakaoTalk Share / Native Web Share API
  const kakaoBtn = document.getElementById('btn-share-kakao');
  if (kakaoBtn) {
    kakaoBtn.addEventListener('click', () => {
      // 1. If Web Share API is available (primarily mobile Chrome/Safari), use it
      if (navigator.share) {
        navigator.share({
          title: title,
          text: desc,
          url: url
        })
        .then(() => console.log('Successfully shared'))
        .catch(err => console.log('Error sharing:', err));
      } else {
        // 2. Fallback: Copy link and tell user
        navigator.clipboard.writeText(url)
          .then(() => {
            showToast('카카오톡 공유', '링크가 클립보드에 복사되었습니다! 카카오톡 대화방에 붙여넣기(Ctrl+V) 하세요.', 'success');
          })
          .catch(() => {
            showToast('공유 실패', '주소창의 주소를 복사해 주세요.', 'warning');
          });
      }
    });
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
  
  // Re-create icons for newly added HTML
  if (window.lucide) {
    lucide.createIcons();
  }
  
  // Remove toast from DOM after it fades out (5 seconds total)
  setTimeout(() => {
    toast.remove();
  }, 5000);
}
