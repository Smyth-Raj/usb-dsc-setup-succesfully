#!/bin/bash
# Rajendra Verma 
set -e  # Exit on error

JSON_FILE="C:\\tempDsc\\certs\\data.json"

# needs to create data.json file from the powershell scripts 
# change the script to run the next code 
# automate in the temp/dsc/certs 

echo "🛠️ Setting up directories and files..."

# --- Function to extract a JSON field value (string) without jq ---
extract_json_field() {
  local field="$1"
  local file="$2"
  grep -oP "\"$field\"\s*:\s*\"[^\"]*\"" "$file" | head -1 | sed -E "s/\"$field\"\s*:\s*\"([^\"]*)\"/\1/" | xargs
}

# --- Function to build -subj from subject string ---
build_subj() {
  local subj_str="$1"
  local subj=""
  declare -A field_map

  # Validate subject string
  if [[ -z "$subj_str" || "$subj_str" =~ ^[[:space:]]*$ ]]; then
    echo "❌ Error: subject field is empty or invalid in JSON"
    exit 1
  fi

  # Check for unexpected paths (e.g., Windows paths)
  if [[ "$subj_str" =~ ^[A-Za-z]:/ ]]; then
    echo "❌ Error: subject contains invalid path-like structure: $subj_str"
    exit 1
  fi

  # Parse subject string into key-value pairs
  IFS=',' read -ra parts <<< "$subj_str"
  for part in "${parts[@]}"; do
    part=$(echo "$part" | xargs)
    key=${part%%=*}
    val=${part#*=}
    key_upper=$(echo "$key" | tr '[:lower:]' '[:upper:]')

    # Map keys to OpenSSL-compatible fields
    case "$key_upper" in
      C) key_upper="C" ;;
      ST|S) key_upper="ST" ;;
      L|LOCALITYNAME) key_upper="L" ;;
      O) key_upper="O" ;;
      OU|ORGANIZATIONALUNITNAME) key_upper="OU" ;;
      CN) key_upper="CN" ;;
      EMAILADDRESS) key_upper="emailAddress" ;;
      SERIALNUMBER) key_upper="serialNumber" ;;
      POSTALCODE) key_upper="postalCode" ;;
      PHONE) continue ;;  # Skip unsupported
      *) continue ;;      # Skip unknown
    esac

    # Store valid field
    if [[ -n "$val" ]]; then
      val=$(echo "$val" | sed 's/[\/=,+<>#;"]/\\&/g')
      field_map["$key_upper"]="$val"
    fi
  done

  # Ensure CN is present (required by policy)
  if [[ -z "${field_map[CN]}" ]]; then
    echo "❌ Error: commonName (CN) is required but missing in subject"
    exit 1
  fi

  # Build subject in standard order: C, ST, L, O, OU, CN, serialNumber, postalCode, emailAddress
  for key in "C" "ST" "L" "O" "OU" "CN" "serialNumber" "postalCode" "emailAddress"; do
    if [[ -n "${field_map[$key]}" ]]; then
      subj+="/$key=${field_map[$key]}"
    fi
  done

  if [[ -z "$subj" ]]; then
    echo "❌ Error: no valid subject fields found in JSON"
    exit 1
  fi

  echo "${subj}"
}

# --- Generate req_distinguished_name section for OpenSSL config ---
generate_req_dn_section() {
  local subj_str="$1"
  local dn_lines=""

  IFS=',' read -ra parts <<< "$subj_str"
  for part in "${parts[@]}"; do
    part=$(echo "$part" | xargs)
    key=${part%%=*}
    val=${part#*=}
    key_upper=$(echo "$key" | tr '[:lower:]' '[:upper:]')

    case "$key_upper" in
      C) dn_key="C" ;;
      ST|S) dn_key="ST" ;;
      L|LOCALITYNAME) dn_key="L" ;;
      O) dn_key="O" ;;
      OU|ORGANIZATIONALUNITNAME) dn_key="OU" ;;
      CN) dn_key="CN" ;;
      EMAILADDRESS) dn_key="emailAddress" ;;
      SERIALNUMBER) dn_key="serialNumber" ;;
      POSTALCODE) dn_key="postalCode" ;;
      PHONE) continue ;;
      *) continue ;;
    esac

    dn_lines+="$dn_key = $val"$'\n'
  done

  echo "$dn_lines"
}

# --- Extract startdate and enddate in GeneralizedTime format ---
extract_dates() {
  local start=$(extract_json_field "validFrom" "$JSON_FILE")
  local end=$(extract_json_field "validTo" "$JSON_FILE")

  start_date=$(date -d "$start" -u +%Y%m%d%H%M%SZ)
  end_date=$(date -d "$end" -u +%Y%m%d%H%M%SZ)

  if [[ -z "$start_date" || -z "$end_date" ]]; then
    echo "❌ Error: validFrom or validTo missing or invalid in JSON"
    exit 1
  fi

  echo "$start_date" "$end_date"
}

# --- Start main script execution ---

SUBJECT_STR=$(extract_json_field "subject" "$JSON_FILE")

echo "🛠️ Creating directories..."
mkdir -p rootCA certs private crl
chmod 700 private

# Reset CA database
rm -f index.txt serial rootCA/rootCA.srl
echo 1000 > serial
touch index.txt

echo "🛠️ Building subject and DN section..."
SUBJ=$(build_subj "$SUBJECT_STR")
DN_SECTION=$(generate_req_dn_section "$SUBJECT_STR")

echo "🛠️ Extracting validity dates..."
read STARTDATE ENDDATE < <(extract_dates)

echo "🛠️ Creating OpenSSL config..."
cat > openssl.cnf <<EOL
[ ca ]
default_ca = CA_default

[ CA_default ]
dir               = .
certs             = \$dir/certs
crl_dir           = \$dir/crl
database          = \$dir/index.txt
new_certs_dir     = \$dir/certs
certificate       = \$dir/rootCA/rootCA.pem
private_key       = \$dir/private/rootCA.key
serial            = \$dir/serial
RANDFILE          = \$dir/private/.rand
default_md        = sha256
default_days      = 1095
policy            = policy_match

[ policy_match ]
countryName             = optional
stateOrProvinceName     = optional
localityName            = optional
organizationName        = optional
organizationalUnitName  = optional
commonName              = supplied
emailAddress            = optional
serialNumber            = optional
postalCode              = optional

[ req ]
default_bits        = 2048
default_md          = sha256
prompt              = no
distinguished_name  = req_distinguished_name

[ req_distinguished_name ]
$DN_SECTION

[ oid_section ]
customOID = 2.5.4.20
EOL

echo "Subject to use for -subj: $SUBJ"

echo "🔑 Generating Root CA key..."
openssl genrsa -out private/rootCA.key 2048

echo "📜 Creating Root CA certificate..."
openssl req -x509 -new -nodes -key private/rootCA.key -sha256 -days 3650 \
  -out rootCA/rootCA.pem \
  -subj "//$SUBJ"

if [ ! -f rootCA/rootCA.pem ]; then
  echo "❌ Error: Root CA certificate was not created. Exiting."
  exit 1
fi

echo "🔑 Generating user private key..."
openssl genrsa -out private/user.key 2048

echo "📝 Creating user CSR..."
openssl req -new -key private/user.key -out certs/user.csr \
  -subj "//$SUBJ"

echo "🔍 Verifying CSR subject..."
openssl req -in certs/user.csr -noout -subject

echo "📆 Signing user certificate with dynamic validity period..."
openssl ca -config openssl.cnf -notext -batch \
  -startdate "$STARTDATE" -enddate "$ENDDATE" \
  -in certs/user.csr -out certs/certMan.cer

if [ -f certs/certMan.cer ]; then
  echo "✅ certMan.cer successfully created!"
else
  echo "❌ Error: certMan.cer was not created."
  exit 1
fiera

echo "📦 Creating PKCS#12 (.p12) file with no password..."
openssl pkcs12 -export \
  -out "C:\tempDsc\certs\certMan1.p12" \
  -inkey private/user.key \
  -in certs/certMan.cer \
  -certfile rootCA/rootCA.pem \
  -password pass:

if [ -f C:/tempDsc/certs/certMan1.p12 ]; then
  echo "✅ .p12 file created with no password!"
else
  echo "❌ Error: .p12 file not created."
  exit 1
fi
echo "🎉 All done!"
