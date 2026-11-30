<?php

return [

    /*
    |--------------------------------------------------------------------------
    | Third Party Services
    |--------------------------------------------------------------------------
    |
    | This file is for storing the credentials for third party services such
    | as Mailgun, Postmark, AWS and more. This file provides the de facto
    | location for this type of information, allowing packages to have
    | a conventional file to locate the various service credentials.
    |
    */

    'ia' => [
        'gemini_keys' => env('GEMINI_API_KEY'),
        'deepseek_keys' => env('DEEPSEEK_API_KEY'),
        'groq_keys' => env('GROQ_API_KEY'),
    ],

    'abacatepay' => [
        'api_key' => env('ABACATEPAY_API_KEY'),
        'webhook_secret' => env('ABACATEPAY_WEBHOOK_SECRET'),
        'timeout' => (int) env('ABACATEPAY_TIMEOUT', 10),
        'connect_timeout' => (int) env('ABACATEPAY_CONNECT_TIMEOUT', 5),
    ],

    'postmark' => [
        'key' => env('POSTMARK_API_KEY'),
    ],

    'resend' => [
        'key' => env('RESEND_API_KEY'),
    ],

    'ses' => [
        'key' => env('AWS_ACCESS_KEY_ID'),
        'secret' => env('AWS_SECRET_ACCESS_KEY'),
        'region' => env('AWS_DEFAULT_REGION', 'us-east-1'),
    ],

    'slack' => [
        'notifications' => [
            'bot_user_oauth_token' => env('SLACK_BOT_USER_OAUTH_TOKEN'),
            'channel' => env('SLACK_BOT_USER_DEFAULT_CHANNEL'),
        ],
    ],

];
