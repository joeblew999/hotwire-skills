#!/usr/bin/env bash
# The dev server's certificate, for https://localhost and https://10.0.2.2 (the Android emulator's address for this
# Mac), made by mkcert with its local CA. Made once; the files are in .certs/ (not committed).
source "$(dirname "$0")/lib.sh"
ensure_certs
echo "Certificate: $CERT_DIR/dev.pem, signed by $(mkcert -CAROOT)/rootCA.pem"
