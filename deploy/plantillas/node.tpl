# MenuyApp: envía %domain% al programa en 127.0.0.1:@PUERTO@. Creada por deploy/instalar.sh
server {
	listen      %ip%:%proxy_port%;
	server_name %domain_idn% %alias_idn%;
	error_log   /var/log/%web_system%/domains/%domain%.error.log error;
	access_log  /var/log/%web_system%/domains/%domain%.log combined;

	include %home%/%user%/conf/web/%domain%/nginx.forcessl.conf*;

	# Fotos, PDF de la carta y modelos 3D.
	client_max_body_size 30m;

	location ~ /\.(?!well-known\/|file) {
		deny all;
		return 404;
	}

	location / {
		proxy_pass http://127.0.0.1:@PUERTO@;
		proxy_http_version 1.1;
		proxy_set_header Connection "";
		proxy_set_header Host $host;
		proxy_set_header X-Real-IP $remote_addr;
		proxy_set_header X-Forwarded-For $remote_addr;
		proxy_set_header X-Forwarded-Proto $scheme;
		proxy_read_timeout 60s;
	}

	# Avisos en vivo: sin esperar a llenar memoria y con la conexión abierta.
	location = /api/live {
		proxy_pass http://127.0.0.1:@PUERTO@;
		proxy_http_version 1.1;
		proxy_set_header Connection "";
		proxy_set_header Host $host;
		proxy_set_header X-Real-IP $remote_addr;
		proxy_set_header X-Forwarded-For $remote_addr;
		proxy_set_header X-Forwarded-Proto $scheme;
		proxy_buffering off;
		proxy_cache off;
		gzip off;
		proxy_read_timeout 1h;
	}

	include %home%/%user%/conf/web/%domain%/nginx.conf_*;
}
