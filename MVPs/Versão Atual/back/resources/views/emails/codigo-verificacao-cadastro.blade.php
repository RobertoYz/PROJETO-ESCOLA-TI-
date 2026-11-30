@extends('emails.layout')

@section('conteudo')
    <h1 style="font-size:24px">Confirme seu e-mail</h1>
    <p>Olá{{ $nome ? ', '.$nome : '' }}! Digite este código na tela de cadastro.</p>
    <p style="color:#205790;font-size:32px;font-weight:bold;letter-spacing:5px">{{ $codigo }}</p>
    <p>O código é válido por 15 minutos. Se você não solicitou este cadastro, ignore esta mensagem.</p>
@endsection
