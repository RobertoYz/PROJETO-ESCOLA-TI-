<?php

namespace App\Mail;

use Illuminate\Mail\Mailable;
use Illuminate\Mail\Mailables\Content;
use Illuminate\Mail\Mailables\Envelope;

/**
 * E-mail transacional no layout padrão (resources/views/emails/mensagem.blade.php).
 * $dados segue as chaves documentadas na view: titulo, nome, paragrafos, destaque,
 * depois, botao, mostrarLink e rodape. Todo conteúdo é texto puro e é escapado pelo Blade.
 */
class MensagemAnjoNexusMail extends Mailable
{
    public function __construct(public string $assunto, public array $dados)
    {
    }

    public function envelope(): Envelope
    {
        return new Envelope(subject: $this->assunto);
    }

    public function content(): Content
    {
        return new Content(view: 'emails.mensagem', with: $this->dados);
    }
}
