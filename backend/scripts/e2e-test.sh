#!/usr/bin/env bash
# End-to-end acceptance test for the Hotel Management System API.
# Runs against a live server on http://localhost:3000
set -u
BASE="http://localhost:3000/api"
PASS=0; FAIL=0
jqf() { node -e 'let d="";process.stdin.on("data",c=>d+=c);process.stdin.on("end",()=>{try{const o=JSON.parse(d);const e=process.argv[1];const expr=e.startsWith("(")?e.slice(0,1)+"o."+e.slice(1):"o."+e;console.log(eval(expr))}catch(err){console.log("")}})' "$1"; }

check() { # check <label> <actual> <expected>
  if [ "$2" = "$3" ]; then PASS=$((PASS+1)); echo "PASS: $1"; else FAIL=$((FAIL+1)); echo "FAIL: $1 (got: $2, want: $3)"; fi
}

# --- 1. Register a fresh customer -------------------------------------------
EMAIL="test$(date +%s)@example.com"
REG=$(curl -s -X POST "$BASE/auth/register" -H "Content-Type: application/json" \
  -d "{\"name\":\"Test User\",\"email\":\"$EMAIL\",\"password\":\"Password123\",\"phone\":\"+911234567890\"}")
CUST_TOKEN=$(echo "$REG" | jqf "token")
check "register returns token" "$([ -n "$CUST_TOKEN" ] && echo ok)" "ok"
check "register sets role" "$(echo "$REG" | jqf "user.role")" "customer"

# --- 2. Login as admin -------------------------------------------------------
ADMIN=$(curl -s -X POST "$BASE/auth/login" -H "Content-Type: application/json" \
  -d '{"email":"admin@hms.com","password":"Admin@123"}')
ADMIN_TOKEN=$(echo "$ADMIN" | jqf "token")
check "admin login token" "$([ -n "$ADMIN_TOKEN" ] && echo ok)" "ok"
check "admin login role" "$(echo "$ADMIN" | jqf "user.role")" "admin"

# --- 3. Admin-only routes reject customer token (403) -------------------------
CODE=$(curl -s -o /dev/null -w "%{http_code}" "$BASE/reports/overview" -H "Authorization: Bearer $CUST_TOKEN")
check "admin route rejects customer (403)" "$CODE" "403"
CODE=$(curl -s -o /dev/null -w "%{http_code}" "$BASE/reports/overview")
check "admin route rejects anonymous (401)" "$CODE" "401"

# --- 4. Hotel search with filters ----------------------------------------------
SEARCH=$(curl -s "$BASE/hotels?city=Mumbai&starRating=5")
check "search city+stars count" "$(echo "$SEARCH" | jqf "count")" "1"
SEARCH2=$(curl -s "$BASE/hotels?minPrice=10000")
check "search by price" "$(echo "$SEARCH2" | jqf "count")" "1"
check "avg rating included" "$([ "$(echo "$SEARCH2" | jqf "hotels[0].avg_rating !== undefined")" = "true" ] && echo ok)" "ok"

# --- 5. Availability + booking overlap ----------------------------------------
# Room 101 (hotel 1) bookable for future dates
FUT1=$(date -d "+5 days" +%F); FUT2=$(date -d "+7 days" +%F)
AVAIL=$(curl -s "$BASE/rooms/availability?hotelId=1&checkIn=$FUT1&checkOut=$FUT2")
ROOM_ID=$(echo "$AVAIL" | jqf "rooms[0].room_id")
check "availability returns rooms" "$([ -n "$ROOM_ID" ] && [ "$ROOM_ID" != "null" ] && echo ok)" "ok"

BOOK=$(curl -s -X POST "$BASE/bookings" -H "Content-Type: application/json" -H "Authorization: Bearer $CUST_TOKEN" \
  -d "{\"room_id\":$ROOM_ID,\"check_in_date\":\"$FUT1\",\"check_out_date\":\"$FUT2\"}")
BOOK_ID=$(echo "$BOOK" | jqf "booking_id")
check "booking created pending" "$([ -n "$BOOK_ID" ] && [ "$BOOK_ID" != "undefined" ] && echo ok)" "ok"
check "total amount computed (2 nights)" "$(echo "$BOOK" | jqf "total_amount")" "$(echo "$AVAIL" | jqf "(rooms[0].price_per_night * 2)")"

# Overlap: +6 to +8 days overlaps +5..+7
OVL=$(curl -s -X POST "$BASE/bookings" -H "Content-Type: application/json" -H "Authorization: Bearer $CUST_TOKEN" \
  -d "{\"room_id\":$ROOM_ID,\"check_in_date\":\"$(date -d "+6 days" +%F)\",\"check_out_date\":\"$(date -d "+8 days" +%F)\"}")
check "overlapping booking rejected" "$(echo "$OVL" | jqf "success")" "false"

# --- 6. Payment success confirms booking --------------------------------------
PAY=$(curl -s -X POST "$BASE/payments" -H "Content-Type: application/json" -H "Authorization: Bearer $CUST_TOKEN" \
  -d "{\"booking_id\":$BOOK_ID,\"payment_method\":\"Card\",\"outcome\":\"success\"}")
check "payment success message" "$(echo "$PAY" | jqf "payment.payment_status")" "Success"
check "booking confirmed after payment" "$(echo "$PAY" | jqf "booking_status")" "Confirmed"

# --- 7. Admin check-in / check-out ---------------------------------------------
IN=$(curl -s -X PUT "$BASE/bookings/$BOOK_ID/checkin" -H "Authorization: Bearer $ADMIN_TOKEN")
check "check-in ok" "$(echo "$IN" | jqf "success")" "true"
OUT=$(curl -s -X PUT "$BASE/bookings/$BOOK_ID/checkout" -H "Authorization: Bearer $ADMIN_TOKEN")
check "check-out ok" "$(echo "$OUT" | jqf "success")" "true"

# --- 8. Cancellation frees the room ---------------------------------------------
CANCEL_BOOK=$(curl -s -X POST "$BASE/bookings" -H "Content-Type: application/json" -H "Authorization: Bearer $CUST_TOKEN" \
  -d "{\"room_id\":$ROOM_ID,\"check_in_date\":\"$(date -d "+20 days" +%F)\",\"check_out_date\":\"$(date -d "+22 days" +%F)\"}")
CANCEL_ID=$(echo "$CANCEL_BOOK" | jqf "booking_id")
CANCEL=$(curl -s -X PUT "$BASE/bookings/$CANCEL_ID/cancel" -H "Authorization: Bearer $CUST_TOKEN")
check "cancel succeeds" "$(echo "$CANCEL" | jqf "success")" "true"
# Same room, same dates, should now be bookable
REBOOK=$(curl -s -X POST "$BASE/bookings" -H "Content-Type: application/json" -H "Authorization: Bearer $CUST_TOKEN" \
  -d "{\"room_id\":$ROOM_ID,\"check_in_date\":\"$(date -d "+20 days" +%F)\",\"check_out_date\":\"$(date -d "+22 days" +%F)\"}")
check "room free again after cancel" "$(echo "$REBOOK" | jqf "success")" "true"
REBOOK_ID=$(echo "$REBOOK" | jqf "booking_id")
# Clean up: pay + checkout so it doesn't clutter; or cancel again
curl -s -X PUT "$BASE/bookings/$REBOOK_ID/cancel" -H "Authorization: Bearer $CUST_TOKEN" > /dev/null

# --- 9. Review only after CheckedOut ---------------------------------------------
REV_PRE=$(curl -s -X POST "$BASE/reviews" -H "Content-Type: application/json" -H "Authorization: Bearer $CUST_TOKEN" \
  -d "{\"hotel_id\":2,\"rating\":5,\"comment\":\"Great stay\"}")
check "review blocked before checkout" "$(echo "$REV_PRE" | jqf "success")" "false"
# Our test user has a CheckedOut booking at hotel 1 (room was in hotel 1)
REV_POST=$(curl -s -X POST "$BASE/reviews" -H "Content-Type: application/json" -H "Authorization: Bearer $CUST_TOKEN" \
  -d "{\"hotel_id\":1,\"rating\":5,\"comment\":\"Amazing stay at Grand Horizon\"}")
check "review allowed after checkout" "$(echo "$REV_POST" | jqf "success")" "true"
check "duplicate review blocked" "$(curl -s -X POST "$BASE/reviews" -H "Content-Type: application/json" -H "Authorization: Bearer $CUST_TOKEN" -d '{"hotel_id":1,"rating":4}' | jqf "success")" "false"

# --- 10. Reports -------------------------------------------------------------------
REP=$(curl -s "$BASE/reports/overview" -H "Authorization: Bearer $ADMIN_TOKEN")
check "report revenue > 0" "$([ "$(echo "$REP" | jqf "revenue.total_revenue")" -gt 0 ] && echo ok)" "ok"
check "report has occupancy" "$([ "$(echo "$REP" | jqf "occupancy.length")" -ge 1 ] && echo ok)" "ok"
check "report bookings by status" "$([ "$(echo "$REP" | jqf "bookings_by_status.length")" -ge 1 ] && echo ok)" "ok"
check "report top hotels" "$([ "$(echo "$REP" | jqf "top_rated_hotels.length")" -ge 1 ] && echo ok)" "ok"

# --- Bonus: customer management admin route ----------------------------------------
CUST_LIST=$(curl -s "$BASE/admin/customers" -H "Authorization: Bearer $ADMIN_TOKEN")
NEW_CID=$(echo "$REG" | jqf "user.user_id")
check "admin lists customers" "$([ "$(echo "$CUST_LIST" | jqf "customers.length")" -ge 1 ] && echo ok)" "ok"
DEACT=$(curl -s -X PUT "$BASE/admin/customers/$NEW_CID/deactivate" -H "Authorization: Bearer $ADMIN_TOKEN")
check "admin deactivates customer" "$(echo "$DEACT" | jqf "success")" "true"
LG=$(curl -s -X POST "$BASE/auth/login" -H "Content-Type: application/json" -d "{\"email\":\"$EMAIL\",\"password\":\"Password123\"}")
check "deactivated customer cannot login" "$(echo "$LG" | jqf "success")" "false"
curl -s -X PUT "$BASE/admin/customers/$NEW_CID/activate" -H "Authorization: Bearer $ADMIN_TOKEN" > /dev/null

echo ""
echo "==================================="
echo "RESULTS: $PASS passed, $FAIL failed"
echo "==================================="
[ "$FAIL" -eq 0 ]
