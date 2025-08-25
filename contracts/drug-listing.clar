;; DrugListing.clar: Core contract for listing and managing generic drug listings in a decentralized marketplace

;; Constants
(define-constant ERR-UNAUTHORIZED u100)
(define-constant ERR-INVALID-LISTING u101)
(define-constant ERR-ALREADY-EXISTS u102)
(define-constant ERR-INVALID-PARAM u103)
(define-constant ERR-PAUSED u104)
(define-constant ERR-EXPIRED u105)
(define-constant ERR-INSUFFICIENT-QUANTITY u106)
(define-constant ERR-NOT-OWNER u107)
(define-constant ERR-MAX-TAGS-EXCEEDED u108)
(define-constant ERR-INVALID-STATUS u109)
(define-constant ERR-COMPLIANCE-FAILED u110)

(define-constant MAX-DRUG-NAME-LEN u100)
(define-constant MAX-DOSAGE-LEN u50)
(define-constant MAX-DESCRIPTION-LEN u500)
(define-constant MAX_TAGS u10)
(define-constant MAX_METADATA-LEN u1000)

(define-constant CONTRACT-OWNER tx-sender)
(define-constant STATUS-ACTIVE "active")
(define-constant STATUS-PAUSED "paused")
(define-constant STATUS_ARCHIVED "archived")

;; Data Variables
(define-data-var next-listing-id uint u1)
(define-data-var contract-paused bool false)
(define-data-var admin principal tx-sender)

;; Data Maps
(define-map listings
  { listing-id: uint }
  {
    manufacturer: principal,
    drug-name: (string-ascii 100),
    dosage: (string-ascii 50),
    description: (string-utf8 500),
    price-per-unit: uint, ;; in microSTX
    available-quantity: uint,
    total-quantity: uint,
    expiry-block: uint,
    creation-block: uint,
    last-updated: uint,
    authenticity-hash: (buff 32), ;; SHA256 hash for drug verification
    compliance-status: bool,
    zone-code: (string-ascii 20), ;; e.g., ISO country code or poverty zone identifier
    status: (string-ascii 20)
  }
)

(define-map listing-tags
  { listing-id: uint }
  { tags: (list 10 (string-ascii 30)) } ;; e.g., "antibiotic", "pain-relief"
)

(define-map manufacturer-listings
  { manufacturer: principal }
  { listing-ids: (list 100 uint) } ;; Up to 100 listings per manufacturer
)

(define-map drug-categories
  { category: (string-ascii 50) }
  { listing-ids: (list 500 uint) } ;; Global categorization
)

(define-map compliance-records
  { listing-id: uint }
  {
    regulator: principal,
    verification-notes: (string-utf8 200),
    verified-at: uint
  }
)

;; Private Functions
(define-private (is-owner (listing-id uint) (caller principal))
  (match (map-get? listings { listing-id: listing-id })
    listing (is-eq (get manufacturer listing) caller)
    false
  )
)

(define-private (append-listing-id (manufacturer principal) (listing-id uint))
  (let ((current-ids (default-to (list) (get listing-ids (map-get? manufacturer-listings { manufacturer: manufacturer })))))
    (if (< (len current-ids) u100)
      (map-set manufacturer-listings { manufacturer: manufacturer } { listing-ids: (unwrap-panic (as-max-len? (append current-ids listing-id) u100)) })
      false
    )
  )
)

(define-private (append-category-listing (category (string-ascii 50)) (listing-id uint))
  (let ((current-ids (default-to (list) (get listing-ids (map-get? drug-categories { category: category })))))
    (if (< (len current-ids) u500)
      (map-set drug-categories { category: category } { listing-ids: (unwrap-panic (as-max-len? (append current-ids listing-id) u500)) })
      false
    )
  )
)

;; Public Functions
(define-public (create-listing 
  (drug-name (string-ascii 100))
  (dosage (string-ascii 50))
  (description (string-utf8 500))
  (price-per-unit uint)
  (total-quantity uint)
  (expiry-block uint)
  (authenticity-hash (buff 32))
  (zone-code (string-ascii 20))
  (tags (list 10 (string-ascii 30)))
  (category (string-ascii 50)))
  (let ((listing-id (var-get next-listing-id)))
    (if (var-get contract-paused)
      (err ERR-PAUSED)
      (if (or 
            (> (len drug-name) MAX-DRUG-NAME-LEN)
            (> (len dosage) MAX-DOSAGE-LEN)
            (> (len description) MAX-DESCRIPTION-LEN)
            (is-eq total-quantity u0)
            (<= expiry-block block-height)
            (> (len tags) MAX_TAGS))
        (err ERR-INVALID-PARAM)
        (begin
          (map-set listings
            { listing-id: listing-id }
            {
              manufacturer: tx-sender,
              drug-name: drug-name,
              dosage: dosage,
              description: description,
              price-per-unit: price-per-unit,
              available-quantity: total-quantity,
              total-quantity: total-quantity,
              expiry-block: expiry-block,
              creation-block: block-height,
              last-updated: block-height,
              authenticity-hash: authenticity-hash,
              compliance-status: false,
              zone-code: zone-code,
              status: STATUS-ACTIVE
            }
          )
          (map-set listing-tags { listing-id: listing-id } { tags: tags })
          (append-listing-id tx-sender listing-id)
          (append-category-listing category listing-id)
          (var-set next-listing-id (+ listing-id u1))
          (print { event: "listing-created", listing-id: listing-id, manufacturer: tx-sender })
          (ok listing-id)
        )
      )
    )
  )
)

(define-public (update-listing 
  (listing-id uint)
  (new-price uint)
  (new-quantity uint)
  (new-description (string-utf8 500)))
  (match (map-get? listings { listing-id: listing-id })
    listing
    (if (var-get contract-paused)
      (err ERR-PAUSED)
      (if (not (is-owner listing-id tx-sender))
        (err ERR-NOT-OWNER)
        (if (>= block-height (get expiry-block listing))
          (err ERR-EXPIRED)
          (if (or 
                (is-eq new-quantity u0)
                (> (len new-description) MAX-DESCRIPTION-LEN))
            (err ERR-INVALID-PARAM)
            (begin
              (map-set listings
                { listing-id: listing-id }
                (merge listing {
                  price-per-unit: new-price,
                  available-quantity: (+ (get available-quantity listing) new-quantity),
                  total-quantity: (+ (get total-quantity listing) new-quantity),
                  description: new-description,
                  last-updated: block-height
                })
              )
              (print { event: "listing-updated", listing-id: listing-id })
              (ok true)
            )
          )
        )
      )
    )
    (err ERR-INVALID-LISTING)
  )
)

(define-public (reduce-quantity (listing-id uint) (amount uint))
  (match (map-get? listings { listing-id: listing-id })
    listing
    (if (var-get contract-paused)
      (err ERR-PAUSED)
      (if (not (is-owner listing-id tx-sender))
        (err ERR-NOT-OWNER)
        (if (>= block-height (get expiry-block listing))
          (err ERR-EXPIRED)
          (if (or (is-eq amount u0) (> amount (get available-quantity listing)))
            (err ERR-INSUFFICIENT-QUANTITY)
            (begin
              (map-set listings
                { listing-id: listing-id }
                (merge listing {
                  available-quantity: (- (get available-quantity listing) amount),
                  last-updated: block-height
                })
              )
              (print { event: "quantity-reduced", listing-id: listing-id, amount: amount })
              (ok true)
            )
          )
        )
      )
    )
    (err ERR-INVALID-LISTING)
  )
)

(define-public (set-compliance (listing-id uint) (notes (string-utf8 200)))
  (match (map-get? listings { listing-id: listing-id })
    listing
    (if (var-get contract-paused)
      (err ERR-PAUSED)
      (if (not (is-eq tx-sender (var-get admin))) ;; Assuming admin is regulator for simplicity
        (err ERR-UNAUTHORIZED)
        (begin
          (map-set listings
            { listing-id: listing-id }
            (merge listing { compliance-status: true })
          )
          (map-set compliance-records
            { listing-id: listing-id }
            {
              regulator: tx-sender,
              verification-notes: notes,
              verified-at: block-height
            }
          )
          (print { event: "compliance-set", listing-id: listing-id })
          (ok true)
        )
      )
    )
    (err ERR-INVALID-LISTING)
  )
)

(define-public (update-status (listing-id uint) (new-status (string-ascii 20)))
  (match (map-get? listings { listing-id: listing-id })
    listing
    (if (var-get contract-paused)
      (err ERR-PAUSED)
      (if (not (is-owner listing-id tx-sender))
        (err ERR-NOT-OWNER)
        (if (and 
              (not (is-eq new-status STATUS-ACTIVE))
              (not (is-eq new-status STATUS-PAUSED))
              (not (is-eq new-status STATUS_ARCHIVED)))
          (err ERR-INVALID-STATUS)
          (begin
            (map-set listings
              { listing-id: listing-id }
              (merge listing {
                status: new-status,
                last-updated: block-height
              })
            )
            (print { event: "status-updated", listing-id: listing-id, status: new-status })
            (ok true)
          )
        )
      )
    )
    (err ERR-INVALID-LISTING)
  )
)

(define-public (add-tags (listing-id uint) (new-tags (list 10 (string-ascii 30))))
  (match (map-get? listing-tags { listing-id: listing-id })
    current
    (if (var-get contract-paused)
      (err ERR-PAUSED)
      (if (not (is-owner listing-id tx-sender))
        (err ERR-NOT-OWNER)
        (let ((combined-tags (concat (get tags current) new-tags)))
          (if (> (len combined-tags) MAX_TAGS)
            (err ERR-MAX-TAGS-EXCEEDED)
            (begin
              (map-set listing-tags { listing-id: listing-id } { tags: combined-tags })
              (print { event: "tags-added", listing-id: listing-id })
              (ok true)
            )
          )
        )
      )
    )
    (err ERR-INVALID-LISTING)
  )
)

(define-public (pause-contract)
  (if (is-eq tx-sender (var-get admin))
    (begin
      (var-set contract-paused true)
      (ok true)
    )
    (err ERR-UNAUTHORIZED)
  )
)

(define-public (unpause-contract)
  (if (is-eq tx-sender (var-get admin))
    (begin
      (var-set contract-paused false)
      (ok true)
    )
    (err ERR-UNAUTHORIZED)
  )
)

(define-public (set-admin (new-admin principal))
  (if (is-eq tx-sender (var-get admin))
    (begin
      (var-set admin new-admin)
      (ok true)
    )
    (err ERR-UNAUTHORIZED)
  )
)

;; Read-Only Functions
(define-read-only (get-listing (listing-id uint))
  (map-get? listings { listing-id: listing-id })
)

(define-read-only (get-listing-tags (listing-id uint))
  (map-get? listing-tags { listing-id: listing-id })
)

(define-read-only (get-manufacturer-listings (manufacturer principal))
  (map-get? manufacturer-listings { manufacturer: manufacturer })
)

(define-read-only (get-category-listings (category (string-ascii 50)))
  (map-get? drug-categories { category: category })
)

(define-read-only (get-compliance-record (listing-id uint))
  (map-get? compliance-records { listing-id: listing-id })
)

(define-read-only (is-contract-paused)
  (var-get contract-paused)
)

(define-read-only (get-next-listing-id)
  (var-get next-listing-id)
)

(define-read-only (get-admin)
  (var-get admin)
)

(define-read-only (is-compliant (listing-id uint))
  (match (map-get? listings { listing-id: listing-id })
    listing (get compliance-status listing)
    false
  )
)

(define-read-only (is-active (listing-id uint))
  (match (map-get? listings { listing-id: listing-id })
    listing (and 
              (is-eq (get status listing) STATUS-ACTIVE)
              (< block-height (get expiry-block listing)))
    false
  )
)