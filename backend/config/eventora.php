<?php
return [
    'translation_enabled'=>env('TIXORA_TRANSLATION_ENABLED',false),
    'azure_translator_key'=>env('AZURE_TRANSLATOR_KEY'),
    'azure_translator_region'=>env('AZURE_TRANSLATOR_REGION',''),
    'translation_monthly_limit'=>env('TIXORA_TRANSLATION_MONTHLY_LIMIT',1900000),
    'translation_languages'=>env('TIXORA_TRANSLATION_LANGUAGES','en,es,de,it,pt,nl,tr,ru,zh-Hans,ja,ko,hi'),
    'website'=>env('EVENTORA_WEBSITE'),
    'support_email'=>env('EVENTORA_SUPPORT_EMAIL'),
    'support_phone'=>env('EVENTORA_SUPPORT_PHONE'),
    'pdf_renderer' => env('TIXORA_PDF_RENDERER'),
    'node_binary' => env('EVENTORA_NODE_BINARY', 'node'),
    'ticket_auto_email' => env('EVENTORA_TICKET_AUTO_EMAIL', true),
];
