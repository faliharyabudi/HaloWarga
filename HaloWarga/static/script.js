/* ========================================
   HaloWarga - Chatbot Frontend Script
   ======================================== */

   const chatBox = document.getElementById('chatBox');
   const msgInput = document.getElementById('msgInput');
   const sendBtn = document.getElementById('sendBtn');
   const suggestions = document.getElementById('suggestions');
   
   // Focus input on page load
   window.addEventListener('load', () => {
       if (msgInput) msgInput.focus();
   });
   
   // Send on Enter key
   if (msgInput) {
       msgInput.addEventListener('keydown', (e) => {
           if (e.key === 'Enter' && !e.shiftKey) {
               e.preventDefault();
               sendMessage();
           }
       });
   }
   
   /**
    * Send a message to the chatbot
    */
   async function sendMessage() {
       const text = msgInput.value.trim();
       if (!text) return;
   
       // Add user message
       addMessage(text, 'user');
       msgInput.value = '';
       msgInput.focus();
   
       // Hide suggestions after first message
       if (suggestions) {
           suggestions.style.display = 'none';
       }
   
       // Show typing indicator
       const typingEl = showTyping();
   
       // Disable send button
       sendBtn.disabled = true;
   
       try {
           const response = await fetch('/chat', {
               method: 'POST',
               headers: { 'Content-Type': 'application/json' },
               body: JSON.stringify({ message: text })
           });
   
           const data = await response.json();
   
           // Remove typing indicator
           removeTyping(typingEl);
   
           // Add bot reply
           addMessage(data.reply, 'bot', data.accuracy);
   
       } catch (error) {
           removeTyping(typingEl);
           addMessage('Terjadi kesalahan koneksi. Silakan coba lagi.', 'bot');
       }
   
       // Re-enable send button
       sendBtn.disabled = false;
   }
   
   /**
    * Send a suggestion chip text
    */
   function sendSuggestion(text) {
       msgInput.value = text;
       sendMessage();
   }
   
   /**
    * Add a message to the chat box
    */
   function addMessage(text, sender, accuracy = null) {
       const row = document.createElement('div');
       row.className = `msg-row ${sender === 'user' ? 'user-row' : 'bot-row'} fade-in`;
   
       const avatarHTML = sender === 'user'
           ? `<div class="msg-avatar-small user-avatar">
                <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="white" stroke-width="2">
                  <path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"/>
                  <circle cx="12" cy="7" r="4"/>
                </svg>
              </div>`
           : `<div class="msg-avatar-small bot-avatar">
                <svg width="18" height="18" viewBox="0 0 32 32" fill="none">
                  <path d="M8 16C8 11.58 11.58 8 16 8C20.42 8 24 11.58 24 16" stroke="white" stroke-width="2.5" stroke-linecap="round"/>
                  <circle cx="12" cy="16" r="2" fill="white"/>
                  <circle cx="20" cy="16" r="2" fill="white"/>
                  <path d="M12 22C12 22 14 24 16 24C18 24 20 22 20 22" stroke="white" stroke-width="2" stroke-linecap="round"/>
                </svg>
              </div>`;
   
       const now = new Date();
       const timeStr = now.getHours().toString().padStart(2, '0') + ':' +
                       now.getMinutes().toString().padStart(2, '0');
   
       let accuracyHTML = '';
       if (accuracy !== null && sender === 'bot') {
           accuracyHTML = `<div class="msg-accuracy">Akurasi: ${accuracy}%</div>`;
       }
   
       const bubbleClass = sender === 'user' ? 'user-bubble' : 'bot-bubble';
   
       row.innerHTML = `
           ${avatarHTML}
           <div class="msg-bubble ${bubbleClass}">
               <div class="msg-text">${escapeHTML(text)}</div>
               ${accuracyHTML}
               <div class="msg-time">${timeStr}</div>
           </div>
       `;
   
       chatBox.appendChild(row);
       chatBox.scrollTop = chatBox.scrollHeight;
   }
   
   /**
    * Show typing indicator
    */
   function showTyping() {
       const row = document.createElement('div');
       row.className = 'msg-row bot-row fade-in';
       row.id = 'typingIndicator';
   
       row.innerHTML = `
           <div class="msg-avatar-small bot-avatar">
               <svg width="18" height="18" viewBox="0 0 32 32" fill="none">
                   <path d="M8 16C8 11.58 11.58 8 16 8C20.42 8 24 11.58 24 16" stroke="white" stroke-width="2.5" stroke-linecap="round"/>
                   <circle cx="12" cy="16" r="2" fill="white"/>
                   <circle cx="20" cy="16" r="2" fill="white"/>
                   <path d="M12 22C12 22 14 24 16 24C18 24 20 22 20 22" stroke="white" stroke-width="2" stroke-linecap="round"/>
               </svg>
           </div>
           <div class="msg-bubble bot-bubble">
               <div class="typing-indicator">
                   <span></span><span></span><span></span>
               </div>
           </div>
       `;
   
       chatBox.appendChild(row);
       chatBox.scrollTop = chatBox.scrollHeight;
   
       return row;
   }
   
   /**
    * Remove typing indicator
    */
   function removeTyping(element) {
       if (element && element.parentNode) {
           element.parentNode.removeChild(element);
       }
   }
   
   /**
    * Clear chat messages
    */
   function clearChat() {
       chatBox.innerHTML = '';
   
       // Re-add welcome message
       const welcomeRow = document.createElement('div');
       welcomeRow.className = 'msg-row bot-row fade-in';
   
       welcomeRow.innerHTML = `
           <div class="msg-avatar-small bot-avatar">
               <svg width="18" height="18" viewBox="0 0 32 32" fill="none">
                   <path d="M8 16C8 11.58 11.58 8 16 8C20.42 8 24 11.58 24 16" stroke="white" stroke-width="2.5" stroke-linecap="round"/>
                   <circle cx="12" cy="16" r="2" fill="white"/>
                   <circle cx="20" cy="16" r="2" fill="white"/>
                   <path d="M12 22C12 22 14 24 16 24C18 24 20 22 20 22" stroke="white" stroke-width="2" stroke-linecap="round"/>
               </svg>
           </div>
           <div class="msg-bubble bot-bubble">
               <div class="msg-text">Halo! Saya <strong>HaloWarga</strong>, chatbot pelayanan desa. Silakan tanyakan informasi tentang layanan desa.</div>
               <div class="msg-time">Sekarang</div>
           </div>
       `;
   
       chatBox.appendChild(welcomeRow);
   
       // Show suggestions again
       if (suggestions) {
           suggestions.style.display = 'flex';
       }
   }
   
   /**
    * Escape HTML to prevent XSS
    */
   function escapeHTML(str) {
       const div = document.createElement('div');
       div.appendChild(document.createTextNode(str));
       return div.innerHTML;
   }
   