{{--
    E-mail genérico no layout padrão. Variáveis (todas texto puro, escapadas pelo Blade):
    - $titulo        string
    - $nome          ?string  saudação "Olá, Nome!"
    - $paragrafos    string[] parágrafos antes do destaque
    - $destaque      ?array   ['titulo' => ?string, 'linhas' => string[], 'tom' => 'info'|'aviso'|'critico']
    - $depois        string[] parágrafos depois do destaque
    - $botao         ?array   ['texto' => string, 'url' => string]
    - $mostrarLink   bool     repete a URL do botão para copiar e colar
    - $rodape        ?string  nota final em texto menor
--}}
@extends('emails.layout')

@php
    $corTom = [
        'info' => '#205790',
        'aviso' => '#b45309',
        'critico' => '#b91c1c',
    ][$destaque['tom'] ?? 'info'] ?? '#205790';
@endphp

@section('conteudo')
    <h1 style="font-size:24px;margin:0 0 16px">{{ $titulo }}</h1>

    @if (!empty($nome))
        <p>Olá, {{ $nome }}!</p>
    @endif

    @foreach ($paragrafos ?? [] as $paragrafo)
        <p>{{ $paragrafo }}</p>
    @endforeach

    @if (!empty($destaque))
        <div style="background:#eef5fc;border-left:4px solid {{ $corTom }};border-radius:8px;padding:12px 16px;margin:20px 0">
            @if (!empty($destaque['titulo']))
                <p style="margin:0 0 6px;font-weight:bold;color:{{ $corTom }}">{{ $destaque['titulo'] }}</p>
            @endif
            @foreach ($destaque['linhas'] ?? [] as $linha)
                <p style="margin:0">{{ $linha }}</p>
            @endforeach
        </div>
    @endif

    @foreach ($depois ?? [] as $paragrafo)
        <p>{{ $paragrafo }}</p>
    @endforeach

    @if (!empty($botao))
        <p style="margin:24px 0">
            <a href="{{ $botao['url'] }}" style="background:#205790;color:#ffffff;padding:12px 22px;border-radius:8px;text-decoration:none;font-weight:bold;display:inline-block">{{ $botao['texto'] }}</a>
        </p>
        @if (!empty($mostrarLink))
            <p style="font-size:13px;color:#4a6378">Se o botão não funcionar, copie e cole este endereço no navegador:</p>
            <p style="font-size:13px;word-break:break-all"><a href="{{ $botao['url'] }}" style="color:#205790">{{ $botao['url'] }}</a></p>
        @endif
    @endif

    @if (!empty($rodape))
        <p style="font-size:13px;color:#4a6378;border-top:1px solid #d6e4f2;padding-top:12px;margin-top:24px">{{ $rodape }}</p>
    @endif
@endsection
