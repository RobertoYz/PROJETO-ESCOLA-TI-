function elemento(tag, classe, texto) {
    const no = document.createElement(tag);
    no.className = classe;
    if (texto !== undefined) no.textContent = texto;
    return no;
}

function abrirDialogo({ titulo, mensagem, textoConfirmar, textoCancelar, icone, corConfirmar }) {
    const anterior = document.getElementById('anjo-modal-backdrop');
    anterior?.close();
    anterior?.remove();
    const dialogo = elemento('dialog', 'modal');
    dialogo.id = 'anjo-modal-backdrop';
    dialogo.setAttribute('aria-labelledby', 'anjo-modal-titulo');
    dialogo.setAttribute('aria-describedby', 'anjo-modal-mensagem');
    const cabecalho = elemento('header', 'modal-cabecalho');
    const nome = elemento('h2', 'modal-titulo linha');
    nome.id = 'anjo-modal-titulo';
    const classe = String(icone || '').match(/^(?:(ph|ph-fill) )?(ph-[a-z0-9-]+)$/);
    if (classe) {
        const simbolo = elemento('i', (classe[1] || 'ph') + ' ' + classe[2]);
        simbolo.setAttribute('aria-hidden', 'true');
        nome.append(simbolo);
    }
    nome.append(document.createTextNode(titulo));
    cabecalho.append(nome);
    const corpo = elemento('p', 'modal-corpo', mensagem);
    corpo.id = 'anjo-modal-mensagem';
    const rodape = elemento('footer', 'modal-rodape');
    if (textoCancelar) {
        const cancelar = elemento('button', 'btn btn-fantasma', textoCancelar);
        cancelar.id = 'anjo-modal-btn-cancelar';
        cancelar.autofocus = true;
        cancelar.onclick = () => dialogo.close();
        rodape.append(cancelar);
    }
    const confirmar = elemento('button', 'btn btn-primario', textoConfirmar);
    confirmar.id = 'anjo-modal-btn-confirmar';
    if (corConfirmar && CSS.supports('color', corConfirmar)) confirmar.style.backgroundColor = corConfirmar;
    confirmar.onclick = () => dialogo.close('confirmado');
    rodape.append(confirmar);
    dialogo.append(cabecalho, corpo, rodape);
    document.body.append(dialogo);
    return new Promise((resolve) => {
        dialogo.addEventListener('close', () => {
            dialogo.remove();
            resolve(dialogo.returnValue === 'confirmado');
        }, { once: true });
        dialogo.showModal();
    });
}

export function exibirModalAlerta({ titulo = 'Aviso', mensagem = '', tipo = 'info', textoBotao = 'Entendido', icone } = {}) {
    const icones = { sucesso: 'ph-check-circle', erro: 'ph-warning-circle', aviso: 'ph-warning', info: 'ph-info' };
    return abrirDialogo({ titulo, mensagem, icone: icone ?? icones[tipo], textoConfirmar: textoBotao });
}

export function exibirModalConfirmacao({ titulo = 'Confirmação', mensagem = 'Tem certeza que deseja prosseguir?', textoConfirmar = 'Confirmar', textoCancelar = 'Cancelar', corConfirmar, icone = 'ph-question' } = {}) {
    return abrirDialogo({ titulo, mensagem, textoConfirmar, textoCancelar, corConfirmar, icone });
}

window.exibirModalAlerta = exibirModalAlerta;
window.exibirModalConfirmacao = exibirModalConfirmacao;
