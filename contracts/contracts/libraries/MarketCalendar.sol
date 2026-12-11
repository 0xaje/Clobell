// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

/// @title MarketCalendar
/// @notice Deterministic US-equity "24/5" session model, evaluated on-chain.
/// @dev Mirrors packages/sdk/src/calendar.ts exactly. Coinbase tokenized-stock
///      reference feeds publish from Sunday 20:00 ET to Friday 20:00 ET
///      (overnight, pre-market, regular and post-market sessions) and hold
///      through weekends and exchange holidays. Daylight saving follows the US
///      rule (second Sunday of March to first Sunday of November). Holidays and
///      half days are supplied by the caller as a storage mapping of
///      ET day index => status (1 = holiday, 2 = early close).
library MarketCalendar {
    uint256 internal constant DAY = 86_400;
    uint256 internal constant HOUR = 3_600;

    uint8 internal constant HOLIDAY = 1;
    uint8 internal constant EARLY_CLOSE = 2;

    // minutes after ET midnight
    uint256 internal constant OVERNIGHT_START = 1200; // 20:00
    uint256 internal constant PRE_MARKET_START = 240; // 04:00
    uint256 internal constant REGULAR_OPEN = 570; // 09:30
    uint256 internal constant REGULAR_CLOSE = 960; // 16:00
    uint256 internal constant EARLY_REGULAR_CLOSE = 780; // 13:00
    uint256 internal constant POST_MARKET_END = 1200; // 20:00
    uint256 internal constant EARLY_POST_MARKET_END = 1020; // 17:00

    enum Kind {
        REGULAR,
        PRE_MARKET,
        POST_MARKET,
        OVERNIGHT,
        WEEKEND,
        HOLIDAY
    }

    struct Session {
        Kind kind;
        bool referenceLive;
        bool regularOpen;
        bool reopening;
        uint64 coverageStartedAt; // 0 when closed
        uint64 nextCoverageStartAt;
    }

    // ── civil date arithmetic (Howard Hinnant), valid for dates after 1970 ──

    function daysFromCivil(uint256 y, uint256 m, uint256 d) internal pure returns (uint256) {
        uint256 yy = m <= 2 ? y - 1 : y;
        uint256 era = yy / 400;
        uint256 yoe = yy - era * 400;
        uint256 mp = (m + 9) % 12;
        uint256 doy = (153 * mp + 2) / 5 + d - 1;
        uint256 doe = yoe * 365 + yoe / 4 - yoe / 100 + doy;
        return era * 146_097 + doe - 719_468;
    }

    function yearOfDays(uint256 z) internal pure returns (uint256) {
        uint256 zz = z + 719_468;
        uint256 era = zz / 146_097;
        uint256 doe = zz - era * 146_097;
        uint256 yoe = (doe - doe / 1460 + doe / 36_524 - doe / 146_096) / 365;
        uint256 y = yoe + era * 400;
        uint256 doy = doe - (365 * yoe + yoe / 4 - yoe / 100);
        uint256 mp = (5 * doy + 2) / 153;
        uint256 m = mp < 10 ? mp + 3 : mp - 9;
        return m <= 2 ? y + 1 : y;
    }

    /// @return 0 = Sunday ... 6 = Saturday (1970-01-01 was a Thursday).
    function weekday(uint256 day) internal pure returns (uint256) {
        return (day + 4) % 7;
    }

    function nthSunday(uint256 y, uint256 m, uint256 n) internal pure returns (uint256) {
        uint256 first = daysFromCivil(y, m, 1);
        uint256 offset = (7 - weekday(first)) % 7;
        return first + offset + (n - 1) * 7;
    }

    function isUsDst(uint256 t) internal pure returns (bool) {
        uint256 y = yearOfDays(t / DAY);
        uint256 start = nthSunday(y, 3, 2) * DAY + 7 * HOUR;
        uint256 end = nthSunday(y, 11, 1) * DAY + 6 * HOUR;
        return t >= start && t < end;
    }

    /// @notice Seconds New York is behind UTC at `t`.
    function etBehind(uint256 t) internal pure returns (uint256) {
        return isUsDst(t) ? 4 * HOUR : 5 * HOUR;
    }

    function etWallToUtc(uint256 localDay, uint256 minuteOfDay) internal pure returns (uint256) {
        uint256 local = localDay * DAY + minuteOfDay * 60;
        uint256 tryEdt = local + 4 * HOUR;
        if (isUsDst(tryEdt)) return tryEdt;
        return local + 5 * HOUR;
    }

    function etDay(uint256 t) internal pure returns (uint256) {
        return (t - etBehind(t)) / DAY;
    }

    function dayStatus(mapping(uint256 => uint8) storage cal, uint256 day) internal view returns (bool trading, bool early) {
        uint256 wd = weekday(day);
        if (wd == 0 || wd == 6) return (false, false);
        uint8 s = cal[day];
        if (s == HOLIDAY) return (false, false);
        return (true, s == EARLY_CLOSE);
    }

    function _postEnd(bool early) private pure returns (uint256) {
        return early ? EARLY_POST_MARKET_END : POST_MARKET_END;
    }

    function _regularClose(bool early) private pure returns (uint256) {
        return early ? EARLY_REGULAR_CLOSE : REGULAR_CLOSE;
    }

    function _closedKind(uint256 day) private pure returns (Kind) {
        uint256 wd = weekday(day);
        return wd == 0 || wd == 6 ? Kind.WEEKEND : Kind.HOLIDAY;
    }

    /// @notice Classifies `t` against the 24/5 schedule.
    function session(
        mapping(uint256 => uint8) storage cal,
        uint256 t,
        uint256 reopeningWindow,
        uint256 regularOpenWindow
    ) internal view returns (Session memory s) {
        uint256 local = t - etBehind(t);
        uint256 today = local / DAY;
        uint256 minute = (local % DAY) / 60;
        (bool trading, bool early) = dayStatus(cal, today);

        uint256 tradingDay;
        bool live;
        if (minute >= OVERNIGHT_START || (trading && minute >= _postEnd(early))) {
            (bool tomorrowTrading,) = dayStatus(cal, today + 1);
            if (minute >= OVERNIGHT_START && tomorrowTrading) {
                s.kind = Kind.OVERNIGHT;
                tradingDay = today + 1;
                live = true;
            } else {
                s.kind = _closedKind(minute >= OVERNIGHT_START ? today + 1 : today);
            }
        } else if (trading) {
            tradingDay = today;
            live = true;
            if (minute < PRE_MARKET_START) s.kind = Kind.OVERNIGHT;
            else if (minute < REGULAR_OPEN) s.kind = Kind.PRE_MARKET;
            else if (minute < _regularClose(early)) s.kind = Kind.REGULAR;
            else s.kind = Kind.POST_MARKET;
        } else {
            s.kind = _closedKind(today);
        }

        s.referenceLive = live;
        s.regularOpen = s.kind == Kind.REGULAR;

        if (live) {
            uint256 first = tradingDay;
            for (uint256 i = 0; i < 30; i++) {
                (bool pt, bool pe) = dayStatus(cal, first - 1);
                if (!pt || pe) break;
                first -= 1;
            }
            s.coverageStartedAt = uint64(etWallToUtc(first - 1, OVERNIGHT_START));
            s.nextCoverageStartAt = s.coverageStartedAt;
            if (t - s.coverageStartedAt < reopeningWindow) s.reopening = true;
            uint256 firstOpen = etWallToUtc(first, REGULAR_OPEN);
            if (t >= firstOpen && t - firstOpen < regularOpenWindow) s.reopening = true;
        } else {
            uint256 d = today + 1;
            for (uint256 i = 0; i < 30; i++) {
                (bool tr,) = dayStatus(cal, d);
                if (tr) break;
                d += 1;
            }
            s.nextCoverageStartAt = uint64(etWallToUtc(d - 1, OVERNIGHT_START));
        }
    }
}
