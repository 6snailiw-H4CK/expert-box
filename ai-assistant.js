/* =========================================
   IA VIA FUNÇÃO SERVERLESS (NETLIFY)
   ========================================= */

// NÃO COLOQUE CHAVE AQUI!
// A chave fica nas variáveis de ambiente do Netlify
// e é usada dentro de backend/netlify/functions/ai-assistant.js

const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
let recognition = null;

// Configuração do microfone
if (SpeechRecognition) {
  recognition = new SpeechRecognition();
  recognition.lang = 'pt-BR';
  recognition.continuous = false;
} else {
  console.warn("Navegador sem suporte a voz.");
  const btn = document.getElementById('aiMic');
  if (btn) btn.style.display = 'none';
}

/**
 * Botão flutuante de voz
 * - Verifica se usuário é PRO (window.isPro do app.js)
 * - Usa a função askAIBackend para mandar o comando de voz pro servidor
 */
window.toggleVoiceAssistant = function () {
  // Travar em versão DEMO
  if (typeof window.isPro === 'function' && !window.isPro()) {
    if (typeof window.showAlert === 'function') window.showAlert("Funcionalidade exclusiva da versão PRO.");
    else alert("Funcionalidade exclusiva PRO.");
    return;
  }

  if (!recognition) return alert("Use Chrome, Edge ou Samsung Internet.");

  const btn = document.getElementById('aiMic');
  if (!btn) return;

  // Se já estiver ouvindo, para
  if (btn.classList.contains('listening')) {
    recognition.stop();
    btn.classList.remove('listening');
    btn.innerHTML = "🎙️";
    return;
  }

  // Inicia reconhecimento de voz
  recognition.start();
  btn.classList.add('listening');
  btn.innerHTML = "👂";
  if (typeof window.showToast === 'function') window.showToast("Ouvindo...");

  recognition.onresult = async (event) => {
    const transcript = event.results[0][0].transcript;
    btn.classList.remove('listening');
    btn.innerHTML = "⏳";

    console.log("🎤 Texto:", transcript);
    if (typeof window.showToast === 'function') window.showToast(`Processando...`);

    // Chama o backend Netlify
    await askAIBackend(transcript);

    btn.innerHTML = "🎙️";
  };

  recognition.onerror = (e) => {
    btn.classList.remove('listening');
    btn.innerHTML = "🎙️";
    console.error("Erro mic:", e);
    if (typeof window.showToast === 'function') window.showToast("Erro ao ouvir.");
  };
};

/**
 * Chama a função serverless do Netlify
 * Endpoint: /.netlify/functions/ai-assistant
 */
async function askAIBackend(userText) {
  try {
    // Pega categorias atuais do app (para a IA ter contexto)
    let cats = [];
    if (typeof window.state !== 'undefined' && Array.isArray(window.state.categories)) {
      cats = window.state.categories;
    }

    const res = await fetch('/.netlify/functions/ai-assistant', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        text: userText,
        categories: cats
      })
    });

    if (!res.ok) {
      const errTxt = await res.text();
      console.error('Erro HTTP IA:', res.status, errTxt);
      if (typeof window.showToast === 'function') window.showToast("Erro na IA (backend).");
      return;
    }

    // Aqui já vem o JSON que a função serverless montou
    const cmd = await res.json();
    console.log('🤖 Comando IA (backend):', cmd);

    executeAIAction(cmd);

  } catch (error) {
    console.error("Erro backend IA:", error);
    if (typeof window.showToast === 'function') window.showToast(`Erro: ${error.message}`);
  }
}

/**
 * Aplica o comando retornado pela IA
 * (mesma lógica que você já tinha)
 */
function executeAIAction(cmd) {
  if (typeof window.state === 'undefined' || !cmd) return;

  // 1) Transação (despesa / receita)
  if (cmd.action === 'add_tx') {
    const newTx = {
      id: 'ai_' + Date.now(),
      tipo: cmd.tipo,
      categoria: cmd.cat || 'Outros',
      descricao: cmd.desc,
      valor: Number(cmd.val),
      data: cmd.data
    };

    if (!Array.isArray(window.state.tx)) window.state.tx = [];
    window.state.tx.push(newTx);

    if (typeof window.saveState === 'function') window.saveState();
    if (typeof window.updateUI === 'function') window.updateUI();

    // Sincroniza com Google, se existir
    try {
      if (typeof currentUser !== 'undefined' && typeof syncToGoogle === 'function') {
        syncToGoogle({ action: 'transaction', userEmail: currentUser.email, ...newTx });
      }
    } catch (e) {
      console.warn('Falha syncToGoogle:', e);
    }

    if (typeof window.showToast === 'function') {
      window.showToast(`✅ Salvo: ${cmd.desc} (R$ ${cmd.val})`);
    }
  }

  // 2) Conta recorrente
  else if (cmd.action === 'add_rec') {
    const newRec = {
      id: 'ai_rec_' + Date.now(),
      desc: cmd.desc,
      valor: Number(cmd.val),
      dia: cmd.dia,
      history: {}
    };

    if (!Array.isArray(window.state.recurring)) window.state.recurring = [];
    window.state.recurring.push(newRec);

    if (typeof window.saveState === 'function') window.saveState();

    // Se a tela de recorrentes estiver aberta, atualiza
    try {
      const recPage = document.getElementById('rec-page');
      if (recPage && recPage.style.display !== 'none') {
        if (typeof window.renderRecList === 'function') window.renderRecList();
      }
    } catch (e) {
      console.warn('Erro ao atualizar recorrentes:', e);
    }

    if (typeof window.showToast === 'function') {
      window.showToast(`🔄 Recorrente: ${cmd.desc}`);
    }
  }
}
