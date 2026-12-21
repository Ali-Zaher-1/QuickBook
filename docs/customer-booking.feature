@US01 @US02 @US03 @FR3 @FR4 @E2E-CUSTOMER-01
Feature: Customer reservation and availability in Europe/Berlin
  Scenario: Cancelling my pending booking releases the appointment
    Given an active Haircut service with a free future slot
    And I have signed in as a customer
    When I browse available appointments for that service and Berlin date
    Then the free slot is listed
    When I reserve that slot
    Then the new reservation has status "PENDING"
    And the reserved slot is hidden from availability
    When I cancel my reservation
    Then the reservation status is "CANCELLED"
    And the same slot is available again
